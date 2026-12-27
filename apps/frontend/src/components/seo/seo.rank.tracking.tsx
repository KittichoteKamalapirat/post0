'use client';

import 'reflect-metadata';
import { FC, useState } from 'react';
import clsx from 'clsx';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ArrowDown, ArrowUp, Check } from 'lucide-react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Button } from '@post0/react/form/button';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import {
  RowButton,
  Skeleton,
  Switch,
} from '@post0/frontend/components/design/primitives';
import { Fold } from '@post0/frontend/components/design/result';
import {
  SEO_RANK_DEPTH,
  SeoRankKeywordsDto,
  SeoRankTracking,
  SeoTrackedKeyword,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { useSeoRankTracker } from '@post0/frontend/components/seo/use.seo';
import {
  KeywordFields,
  Problem,
  serverMessage,
} from '@post0/frontend/components/seo/seo.form';
import {
  LoadFailed,
  marketLabel,
  seoDate,
} from '@post0/frontend/components/seo/seo.lookups';
import { UpgradeButton } from '@post0/frontend/components/seo/seo.weekly';
import { BuyCredits } from '@post0/frontend/components/seo/seo.credits';
import {
  SeoCredits,
  SeoLookups,
  SeoRankInput,
  SeoRankLookup,
} from '@post0/frontend/components/seo/seo.types';

// runs are 7 days apart, so a longer gap means a week was missed
const ABOUT_A_WEEK = 10 * 24 * 60 * 60 * 1000;

// React escapes what is shown already
const plain = { escapeValue: false };

const useRankText = () => {
  const t = useT();

  const position = ({ current }: SeoTrackedKeyword) => {
    if (!current) {
      return t('seo_rank_track_pending', 'Checked next time');
    }
    if (current.status === 'failed') {
      return t('seo_rank_failed', 'Could not check, not charged');
    }
    if (current.status === 'ranked') {
      return t('seo_rank_position', 'Position {{position}}', {
        position: current.position,
      });
    }
    return current.unread
      ? t('seo_rank_not_found', 'Not found in the top 30')
      : t('seo_rank_missing', 'Not in the top 30');
  };

  // how it moved against the check before, in words
  const change = ({ current, previous, change }: SeoTrackedKeyword) => {
    if (!change || !current) {
      return null;
    }
    if (change === 'new' || !previous) {
      return t('seo_rank_track_first', 'First check');
    }
    if (change === 'unknown') {
      return t('seo_rank_track_unknown', 'Cannot compare with the last check');
    }
    if (change === 'down' && current.position === null) {
      return t('seo_rank_track_out', 'Out of the top 30');
    }
    if (change === 'up' && previous.position === null) {
      return t('seo_rank_track_entered', 'New in the top 30');
    }
    const recent =
      Date.parse(current.date) - Date.parse(previous.date) < ABOUT_A_WEEK;
    const date = seoDate(previous.date);
    if (change === 'same') {
      return recent
        ? t('seo_weekly_same', 'Same as last week')
        : t('seo_weekly_same_date', 'Same as on {{date}}', {
            date,
            interpolation: plain,
          });
    }
    const count = Math.abs(current.position! - previous.position!);
    if (change === 'up') {
      return recent
        ? t('seo_rank_track_up', 'Up {{count}} since last week', { count })
        : t('seo_rank_track_up_date', 'Up {{count}} since {{date}}', {
            count,
            date,
            interpolation: plain,
          });
    }
    return recent
      ? t('seo_rank_track_down', 'Down {{count}} since last week', { count })
      : t('seo_rank_track_down_date', 'Down {{count}} since {{date}}', {
          count,
          date,
          interpolation: plain,
        });
  };

  return { position, change };
};

const WIDTH = 64;
const HEIGHT = 28;
const EDGE = 3;

// position 1 at the top, and a week not in the results on the floor
const Sparkline: FC<Pick<SeoTrackedKeyword, 'keyword' | 'history'>> = ({
  keyword,
  history,
}) => {
  const t = useT();
  const points = history.map(({ position }, index) => ({
    position,
    x:
      history.length === 1
        ? WIDTH / 2
        : EDGE + (index * (WIDTH - EDGE * 2)) / (history.length - 1),
    y:
      EDGE +
      (((position ?? SEO_RANK_DEPTH + 1) - 1) / SEO_RANK_DEPTH) *
        (HEIGHT - EDGE * 2),
  }));

  if (!points.length) {
    return <span className="w-[64px] shrink-0" />;
  }

  return (
    <svg
      role="img"
      aria-label={t(
        'seo_rank_track_history',
        '{{keyword}}: positions, oldest first: {{positions}}',
        {
          keyword,
          positions: history
            .map(
              (p) =>
                p.position ??
                t('seo_rank_track_history_out', 'not in the top 30')
            )
            .join(', '),
          interpolation: plain,
        }
      )}
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="shrink-0 text-post0-ink"
    >
      <polyline
        points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {points.map(({ position, x, y }, index) => (
        <circle
          key={index}
          cx={x}
          cy={y}
          r="2"
          className={
            position === null ? 'fill-white stroke-current' : 'fill-current'
          }
        />
      ))}
    </svg>
  );
};

// what a week costs, and why tracking cannot be started
const Price: FC<{
  cost: number;
  credits: SeoCredits;
  starting?: boolean;
}> = ({ cost, credits, starting }) => {
  const t = useT();
  const { left, monthly, canBuy } = credits;

  return (
    <>
      <p className="text-[13px] text-post0-muted">
        {t('seo_weekly_uses', 'Uses up to {{count}} credits a week', {
          count: cost,
        })}
      </p>
      {starting && left >= cost && !monthly && (
        <p className="text-[13px] font-[600]">
          {t(
            'seo_rank_track_free_runs_out',
            'Your free credits do not renew. Tracking pauses when they run out.'
          )}
        </p>
      )}
      {starting && left < cost && (
        <>
          <Problem
            text={
              monthly
                ? t(
                    'seo_weekly_wait_renewal',
                    'A week uses {{count}} credits and you have {{left}}. You can start it when your monthly credits renew.',
                    { count: cost, left }
                  )
                : canBuy
                ? t(
                    'seo_weekly_needs_more',
                    'A weekly check needs more credits or a plan with monthly credits. A week uses {{count}} credits and you have {{left}}.',
                    { count: cost, left }
                  )
                : t(
                    'seo_weekly_needs_plan',
                    'A weekly check needs a plan with monthly credits. A week uses {{count}} credits and you have {{left}}.',
                    { count: cost, left }
                  )
            }
          />
          {!monthly && (
            <div className="flex flex-wrap gap-[8px]">
              <UpgradeButton />
              <BuyCredits credits={credits} />
            </div>
          )}
        </>
      )}
    </>
  );
};

// free credits are given once, so short of a week there is no next check
const outOfFree = (
  { weeklyCredits }: SeoRankTracking,
  { left, monthly }: SeoCredits
) => !monthly && left < weeklyCredits;

const isPaused = (tracker: SeoRankTracking, credits: SeoCredits) =>
  !!tracker.pausedReason || outOfFree(tracker, credits);

// why no check is coming
const Paused: FC<{ tracker: SeoRankTracking; credits: SeoCredits }> = ({
  tracker,
  credits,
}) => {
  const t = useT();

  if (!outOfFree(tracker, credits)) {
    return (
      <p role="status" className="font-[600] text-post0-ink">
        {t(
          'seo_weekly_paused',
          'Paused: not enough credits. It starts again when you have {{count}} credits.',
          { count: tracker.weeklyCredits }
        )}
      </p>
    );
  }

  return (
    <>
      <p role="status" className="font-[600] text-post0-ink">
        {credits.left
          ? t(
              'seo_rank_track_free_short',
              'Paused: your free credits do not cover a weekly rank check.'
            )
          : t('seo_weekly_free_used', 'Paused: your free credits are used up.')}
      </p>
      <div className="flex flex-wrap gap-[8px] py-[4px]">
        <UpgradeButton />
        <BuyCredits credits={credits} />
      </div>
    </>
  );
};

const useStartTracking = (lookupId: string) => {
  const t = useT();
  const fetch = useFetch();
  const { mutate } = useSeoRankTracker();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    const failed = t(
      'seo_rank_track_start_failed',
      'We could not start tracking. Try again.'
    );
    setStarting(true);
    setError(null);
    try {
      const response = await fetch('/seo/rank-trackers', {
        method: 'POST',
        body: JSON.stringify({ lookupId }),
      });
      if (!response.ok) {
        setError((await serverMessage(response)) || failed);
        return;
      }
      await mutate();
    } catch {
      setError(failed);
    } finally {
      setStarting(false);
    }
  };

  return { start, starting, error };
};

const Tracked: FC<{
  tracker: SeoRankTracking;
  credits: SeoCredits;
  price: number;
  onChanged: () => unknown;
}> = ({ tracker, credits, price, onChanged }) => {
  const t = useT();
  const fetch = useFetch();
  const text = useRankText();
  // the keywords being edited, null while they are only shown
  const [draft, setDraft] = useState<string[] | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const path = `/seo/rank-trackers/${tracker.id}`;
  const emailLabel = t('seo_weekly_email', 'Email me the weekly result');

  const written = (draft || []).map((p) => p.trim()).filter(Boolean);
  const wrong = () =>
    validateSync(
      plainToInstance(SeoRankKeywordsDto, { keywords: written })
    ).find((p) => p.property === 'keywords');

  // gone means it was stopped from somewhere else
  const send = async (
    url: string,
    options: RequestInit,
    failed: string
  ): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(url, options);
      if (!response.ok && response.status !== 404) {
        setError((await serverMessage(response)) || failed);
        return false;
      }
      await onChanged();
      return true;
    } catch {
      setError(failed);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const notSaved = t(
    'seo_weekly_email_failed',
    'We could not save that. Try again.'
  );

  const save = async () => {
    setTried(true);
    if (wrong()) {
      return;
    }
    const saved = await send(
      `${path}/keywords`,
      { method: 'PUT', body: JSON.stringify({ keywords: written }) },
      notSaved
    );
    if (saved) {
      setDraft(null);
    }
  };

  const stop = async () => {
    const sure = await deleteDialog(
      t(
        'seo_rank_track_stop_confirm',
        'No new weekly rank checks will run. Your past checks stay.'
      ),
      t('seo_weekly_stop_yes', 'Stop'),
      t('seo_rank_track_stop_title', 'Stop rank tracking?'),
      undefined,
      true
    );
    if (sure) {
      await send(
        path,
        { method: 'DELETE' },
        t(
          'seo_rank_track_stop_failed',
          'We could not stop tracking. Try again.'
        )
      );
    }
  };

  if (draft) {
    return (
      <div className="flex flex-col gap-[10px]">
        <KeywordFields
          keywords={draft}
          onChange={setDraft}
          wrong={tried ? wrong() : undefined}
          tracked
        />
        <Price cost={written.length * price} credits={credits} />
        {written.length * price > credits.left && (
          <p className="text-[13px] font-[600]">
            {t(
              'seo_rank_track_over',
              'This is more than the {{count}} credits you have left. Tracking pauses if that is still so at the next check.',
              { count: credits.left }
            )}
          </p>
        )}
        <Problem text={error} />
        <div className="flex items-center gap-[10px]">
          <Button className="font-[600]" loading={busy} onClick={save}>
            {t('seo_rank_track_save', 'Save keywords')}
          </Button>
          <RowButton
            onClick={() => {
              setError(null);
              setDraft(null);
            }}
            disabled={busy}
          >
            {t('cancel', 'Cancel')}
          </RowButton>
        </div>
      </div>
    );
  }

  return (
    <>
      <ul className="flex flex-col divide-y divide-post0-hair border-y border-post0-hair">
        {tracker.rows.map((row) => {
          const moved = text.change(row);
          const Arrow =
            row.change === 'up'
              ? ArrowUp
              : row.change === 'down'
              ? ArrowDown
              : null;
          return (
            <li
              key={row.keyword}
              className="flex items-center gap-[12px] py-[10px] mobile:gap-[8px]"
            >
              <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
                <span className="text-[14px] font-[600] [overflow-wrap:anywhere]">
                  {row.keyword}
                </span>
                {!!moved && (
                  <span
                    className={clsx(
                      'flex items-center gap-[4px] text-[13px]',
                      row.change === 'up'
                        ? 'text-emerald-700'
                        : row.change === 'down'
                        ? 'text-post0-amber'
                        : 'text-post0-muted'
                    )}
                  >
                    {!!Arrow && (
                      <Arrow size={13} aria-hidden className="shrink-0" />
                    )}
                    {moved}
                  </span>
                )}
              </div>
              <Sparkline keyword={row.keyword} history={row.history} />
              <span className="w-[96px] mobile:w-[80px] shrink-0 text-end text-[13px] font-[600] tabular-nums">
                {text.position(row)}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-[16px]">
        <div className="flex-1 min-w-0 flex flex-col gap-[2px] text-[13px]">
          <p className="font-[600]">{emailLabel}</p>
          <p className="text-post0-muted">
            {t(
              'seo_rank_track_email_who',
              'Everyone in this workspace gets it, unless they turn it off for themselves. When your weekly AI check runs soon after, both come in one email.'
            )}
          </p>
        </div>
        <Switch
          on={tracker.emailEnabled}
          label={emailLabel}
          disabled={busy}
          onChange={() =>
            void send(
              path,
              {
                method: 'PUT',
                body: JSON.stringify({ emailEnabled: !tracker.emailEnabled }),
              },
              notSaved
            )
          }
        />
      </div>
      <div className="flex flex-col gap-[10px] border-t border-post0-hair pt-[14px]">
        <div className="flex flex-col gap-[2px] text-[13px] text-post0-muted">
          {isPaused(tracker, credits) ? (
            <Paused tracker={tracker} credits={credits} />
          ) : (
            <p>
              {t('seo_weekly_next', 'Next check: {{date}}', {
                date: seoDate(tracker.nextRunAt),
                interpolation: plain,
              })}
            </p>
          )}
          <Price cost={tracker.weeklyCredits} credits={credits} />
          <Problem text={error} />
        </div>
        <div className="flex items-center gap-[10px]">
          <RowButton
            onClick={() => {
              setTried(false);
              setError(null);
              setDraft(tracker.keywords);
            }}
          >
            {t('seo_rank_track_edit', 'Edit keywords')}
          </RowButton>
          <RowButton onClick={stop} disabled={busy}>
            {t('seo_rank_track_stop', 'Stop tracking')}
          </RowButton>
        </div>
      </div>
    </>
  );
};

// nothing tracked yet: the last finished check is what there is to track
const Offer: FC<{
  lookup: SeoLookups['lookups'][number];
  credits: SeoCredits;
  price: number;
}> = ({ lookup, credits, price }) => {
  const t = useT();
  const { domain, keywords } = lookup.input as SeoRankInput;
  const cost = keywords.length * price;
  const { start, starting, error } = useStartTracking(lookup.id);

  return (
    <div className="flex flex-col items-start gap-[8px] mobile:items-stretch">
      <p className="text-[13px] [overflow-wrap:anywhere]">
        <span className="font-[600]">{domain}</span>
        {': '}
        {keywords.join(', ')}
      </p>
      <Button
        className="font-[600]"
        loading={starting}
        disabled={credits.left < cost}
        onClick={start}
      >
        {t('seo_rank_track_start', 'Track these every week')}
      </Button>
      <Price cost={cost} credits={credits} starting />
      <Problem text={error} />
    </div>
  );
};

export const RankTracking: FC<{
  lookups: SeoLookups['lookups'];
  credits: SeoCredits;
  price: number;
}> = ({ lookups, credits, price }) => {
  const t = useT();
  const { data, error, mutate } = useSeoRankTracker();
  const title = t('seo_rank_track_title', 'Track every week');

  if (!data) {
    return error ? (
      <LoadFailed
        text={t('seo_rank_track_load_failed', 'Could not load rank tracking.')}
        onRetry={() => mutate()}
      />
    ) : (
      <Skeleton className="h-[120px] rounded-[12px]" />
    );
  }

  const { tracker } = data;
  const last = lookups.find((p) => p.status === 'done');

  return (
    <section
      aria-label={title}
      className="flex flex-col gap-[14px] bg-white border border-post0-line rounded-[12px] p-[18px]"
    >
      <div className="flex flex-col gap-[2px]">
        <h2 className="text-[15px] font-[600]">{title}</h2>
        <p className="text-[13px] text-post0-muted [overflow-wrap:anywhere]">
          {tracker
            ? [
                tracker.domain,
                marketLabel(tracker.market),
                ...(tracker.latest
                  ? [
                      t('seo_rank_track_checked', 'Checked {{date}}', {
                        date: seoDate(tracker.latest.date),
                        interpolation: plain,
                      }),
                    ]
                  : []),
              ].join(' · ')
            : t(
                'seo_rank_track_intro',
                'We check your keywords on Google every week and show how each one moves.'
              )}
        </p>
      </div>
      {tracker ? (
        <Tracked
          key={tracker.id}
          tracker={tracker}
          credits={credits}
          price={price}
          onChanged={() => mutate()}
        />
      ) : last ? (
        <Offer lookup={last} credits={credits} price={price} />
      ) : (
        <p className="text-[13px] text-post0-muted">
          {t(
            'seo_rank_track_none',
            'Run a check below, then you can track its keywords every week.'
          )}
        </p>
      )}
    </section>
  );
};

const sameWords = (a: string[], b: string[]) => {
  const words = (list: string[]) =>
    list
      .map((p) => p.toLowerCase())
      .sort()
      .join('\n');
  return words(a) === words(b);
};

// on a finished check: track its keywords every week, or instead of what is
export const TrackStart: FC<{
  lookup: SeoRankLookup;
  credits: SeoCredits;
  price: number;
}> = ({ lookup, credits, price }) => {
  const t = useT();
  const { data } = useSeoRankTracker();
  const { start, starting, error } = useStartTracking(lookup.id);

  if (!data || lookup.status !== 'done') {
    return null;
  }

  const { tracker } = data;
  const { domain, market, keywords } = lookup.input;
  const title = t('seo_rank_track_title', 'Track every week');
  const sameSite = tracker?.domain === domain && tracker?.market === market;
  if (sameSite && sameWords(tracker!.keywords, keywords)) {
    return isPaused(tracker!, credits) ? (
      <Fold title={title} aside={t('seo_rank_track_paused', 'Paused')}>
        <div className="flex flex-col items-start gap-[2px] text-[13px]">
          <Paused tracker={tracker!} credits={credits} />
        </div>
      </Fold>
    ) : (
      <Fold title={title} aside={t('seo_weekly_state_on', 'On')}>
        <p className="flex items-center gap-[6px] text-[14px] font-[600]">
          <Check size={16} aria-hidden />
          {t('seo_rank_track_on', 'Weekly tracking is on')}
        </p>
      </Fold>
    );
  }

  const cost = keywords.length * price;
  // another site's history stops being shown, so that is asked first
  const replace = async () => {
    if (tracker && !sameSite) {
      const sure = await deleteDialog(
        t(
          'seo_rank_track_replaces',
          'Stops tracking {{domain}} and tracks this check instead.',
          { domain: tracker.domain, interpolation: plain }
        ),
        t('seo_rank_track_replace_yes', 'Track this'),
        t('seo_rank_track_replace_title', 'Track this check instead?'),
        undefined,
        true
      );
      if (!sure) {
        return;
      }
    }
    await start();
  };

  return (
    <Fold
      title={title}
      aside={tracker ? undefined : t('seo_weekly_state_off', 'Off')}
    >
      <div className="flex flex-col items-start gap-[8px] mobile:items-stretch">
        {!!tracker && (
          <p className="text-[13px] text-post0-muted [overflow-wrap:anywhere]">
            {sameSite
              ? t(
                  'seo_rank_track_keeps',
                  'Replaces the keywords you track with these. Their history stays.'
                )
              : t(
                  'seo_rank_track_replaces',
                  'Stops tracking {{domain}} and tracks this check instead.',
                  { domain: tracker.domain, interpolation: plain }
                )}
          </p>
        )}
        <Button
          className="font-[600]"
          loading={starting}
          disabled={credits.left < cost}
          onClick={replace}
        >
          {tracker
            ? t('seo_rank_track_instead', 'Track these instead')
            : t('seo_rank_track_start', 'Track these every week')}
        </Button>
        <Price cost={cost} credits={credits} starting />
        <Problem text={error} />
      </div>
    </Fold>
  );
};
