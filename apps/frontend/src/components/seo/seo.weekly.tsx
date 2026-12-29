'use client';

import 'reflect-metadata';
import { FC, useState } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { uniq } from 'lodash';
import { useRouter } from 'next/navigation';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Button } from '@post0/react/form/button';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import {
  RowButton,
  Switch,
} from '@post0/frontend/components/design/primitives';
import { Fold } from '@post0/frontend/components/design/result';
import { useDecisionModal } from '@post0/frontend/components/layout/new-modal';
import { usePost0Paywall } from '@post0/frontend/components/billing/post0.paywall';
import {
  SEO_TRACKED_QUESTIONS,
  SeoChange,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { useSeoOverview } from '@post0/frontend/components/seo/use.seo';
import {
  Problem,
  serverMessage,
} from '@post0/frontend/components/seo/seo.form';
import { seoDate } from '@post0/frontend/components/seo/seo.lookups';
import { BuyCredits } from '@post0/frontend/components/seo/seo.credits';
import {
  SeoCheck,
  SeoCredits,
  SeoTracker,
} from '@post0/frontend/components/seo/seo.types';

// runs are 7 days apart, so a longer gap means a week was missed
const DAY = 24 * 60 * 60 * 1000;

// React escapes what is shown already
export const plain = { escapeValue: false };

export const lastWeek = (latest: string, since: string) => {
  const apart = Math.floor((Date.parse(latest) - Date.parse(since)) / DAY);
  return (
    apart >= 6 && apart <= 9 && Date.now() - Date.parse(latest) <= 10 * DAY
  );
};

// how a score moved. recent: since the check of the week before
export const usePointsText = () => {
  const t = useT();

  return ({ by, since }: SeoChange, recent: boolean) => {
    const count = Math.abs(by);
    const date = seoDate(since);
    if (recent) {
      if (!by) {
        return t('seo_weekly_same', 'Same as last week');
      }
      return by > 0
        ? t('seo_weekly_up', 'Up {{count}} points since last week', { count })
        : t('seo_weekly_down', 'Down {{count}} points since last week', {
            count,
          });
    }
    if (!by) {
      return t('seo_weekly_same_date', 'Same as on {{date}}', {
        date,
        interpolation: plain,
      });
    }
    return by > 0
      ? t('seo_weekly_up_date', 'Up {{count}} points since {{date}}', {
          count,
          date,
          interpolation: plain,
        })
      : t('seo_weekly_down_date', 'Down {{count}} points since {{date}}', {
          count,
          date,
          interpolation: plain,
        });
  };
};

const useChange = () => {
  const t = useT();
  const moved = usePointsText();

  return (history: SeoTracker['history']) => {
    const latest = history[history.length - 1];
    if (!latest.score) {
      return latest.status === 'failed'
        ? t(
            'seo_weekly_failed',
            'We could not check this week. You were not charged.'
          )
        : t('seo_no_score', 'No assistant gave an answer this time');
    }
    const previous = history
      .slice(0, -1)
      .reverse()
      .find((p) => p.score);
    if (!previous) {
      return t('seo_weekly_first', 'First week');
    }
    return moved(
      {
        by: latest.score.percent - previous.score.percent,
        since: previous.createdAt,
      },
      lastWeek(latest.createdAt, previous.createdAt)
    );
  };
};

// to a plan, the way the listening page takes someone there
export const UpgradeButton: FC = () => {
  const t = useT();
  const router = useRouter();
  const decision = useDecisionModal();
  const openPost0Paywall = usePost0Paywall();

  const upgrade = async () => {
    if (openPost0Paywall) {
      openPost0Paywall();
      return;
    }
    const go = await decision.open({
      title: t('payment_required', 'Payment Required'),
      description: t(
        'upgrade_required',
        'You need to upgrade to use this feature'
      ),
      approveLabel: t('move_to_billing', 'Move to billing'),
      cancelLabel: t('cancel', 'Cancel'),
    });
    if (go) {
      router.push('/billing');
    }
  };

  return (
    <RowButton onClick={upgrade}>
      {t('post0_upgrade', 'Upgrade to Post0 Pro')}
    </RowButton>
  );
};

export const WeeklyScore: FC<{
  tracker: SeoTracker;
  credits: SeoCredits;
  onOpen: (id: string) => void;
  onChanged: () => unknown;
}> = ({ tracker, credits, onOpen, onChanged }) => {
  const t = useT();
  const fetch = useFetch();
  const change = useChange();
  const [stopping, setStopping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { history } = tracker;
  const latest = history[history.length - 1];
  // shown smaller while the latest week has no score of its own
  const known =
    latest && !latest.score
      ? [...history].reverse().find((p) => p.score)
      : undefined;
  // free credits are given once, so short of a week there is no next check
  const outOfFree = !credits.monthly && credits.left < tracker.weeklyCredits;
  const title = t('seo_weekly_title', 'Your weekly AI score');
  const emailLabel = t('seo_weekly_email', 'Email me the weekly result');

  const toggleEmail = async () => {
    const failed = t(
      'seo_weekly_email_failed',
      'We could not save that. Try again.'
    );
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/seo/trackers/${tracker.id}`, {
        method: 'PUT',
        body: JSON.stringify({ emailEnabled: !tracker.emailEnabled }),
      });
      if (!response.ok) {
        setError(failed);
        return;
      }
      await onChanged();
    } catch {
      setError(failed);
    } finally {
      setSaving(false);
    }
  };

  const stop = async () => {
    const sure = await deleteDialog(
      t(
        'seo_weekly_stop_confirm',
        'No new weekly checks will run. Your past results stay.'
      ),
      t('seo_weekly_stop_yes', 'Stop'),
      t('seo_weekly_stop_title', 'Stop the weekly check?'),
      undefined,
      true
    );
    if (!sure) {
      return;
    }
    const failed = t(
      'seo_weekly_stop_failed',
      'We could not stop the weekly check. Try again.'
    );
    setStopping(true);
    setError(null);
    try {
      const response = await fetch(`/seo/trackers/${tracker.id}`, {
        method: 'DELETE',
      });
      // stopped from somewhere else already
      if (!response.ok && response.status !== 404) {
        setError(failed);
        return;
      }
      await onChanged();
    } catch {
      setError(failed);
    } finally {
      setStopping(false);
    }
  };

  return (
    <section
      aria-label={title}
      className="flex flex-col gap-[14px] bg-white border border-post0-line rounded-[12px] p-[18px]"
    >
      <div className="flex flex-col gap-[2px]">
        <h2 className="text-[15px] font-[600]">{title}</h2>
        <p className="text-[13px] text-post0-muted [overflow-wrap:anywhere]">
          {tracker.brand} · {tracker.domain}
        </p>
      </div>
      {!!latest && (
        <div className="flex items-end gap-[24px] mobile:flex-col mobile:items-stretch mobile:gap-[14px]">
          <div className="flex flex-col gap-[6px]">
            {!!latest.score && (
              <div className="text-[40px] leading-[1] font-[700] tracking-[-0.03em] tabular-nums">
                {t('seo_percent', '{{percent}}%', {
                  percent: latest.score.percent,
                })}
              </div>
            )}
            <p className="text-[14px] font-[600]">{change(history)}</p>
            {!!known?.score && (
              <p className="flex items-baseline gap-[6px]">
                <span className="text-[24px] leading-[1] font-[700] tabular-nums">
                  {t('seo_percent', '{{percent}}%', {
                    percent: known.score.percent,
                  })}
                </span>
                <span className="text-[13px] text-post0-muted">
                  {t('seo_weekly_as_of', 'on {{date}}', {
                    date: seoDate(known.createdAt),
                    interpolation: plain,
                  })}
                </span>
              </p>
            )}
          </div>
          <div className="flex-1 min-w-0 flex justify-end mobile:justify-start">
            {/* wide enough for both days once there are two */}
            <div
              className={clsx(
                'flex flex-col gap-[4px] max-w-full',
                history.length > 1 ? 'min-w-[160px]' : 'min-w-0'
              )}
            >
              <div
                className={clsx(
                  'flex gap-[4px]',
                  history.length > 1
                    ? 'justify-between'
                    : 'justify-end mobile:justify-start'
                )}
              >
                {history.map((point) => {
                  const label = point.score
                    ? t('seo_weekly_bar', '{{date}}: {{percent}}%', {
                        date: seoDate(point.createdAt),
                        percent: point.score.percent,
                        interpolation: plain,
                      })
                    : t('seo_weekly_bar_none', '{{date}}: no answers', {
                        date: seoDate(point.createdAt),
                        interpolation: plain,
                      });
                  return (
                    <button
                      key={point.checkId}
                      type="button"
                      aria-label={label}
                      title={label}
                      onClick={() => onOpen(point.checkId)}
                      className="group w-[28px] min-w-0 h-[64px] flex flex-col justify-end rounded-[4px] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
                    >
                      <span
                        aria-hidden="true"
                        className={clsx(
                          'block w-full min-h-[4px] rounded-[4px] group-hover:opacity-70',
                          !point.score
                            ? 'border border-dashed border-post0-muted'
                            : point === latest
                            ? 'bg-post0-ink'
                            : 'bg-post0-muted'
                        )}
                        style={{ height: `${point.score?.percent ?? 0}%` }}
                      />
                    </button>
                  );
                })}
              </div>
              {/* a phone has no hover to read a bar's day from */}
              <div
                aria-hidden="true"
                className="flex justify-between gap-[8px] whitespace-nowrap text-[11px] text-post0-muted"
              >
                {history.length > 1 && (
                  <span>{seoDate(history[0].createdAt)}</span>
                )}
                <span className="ms-auto">{seoDate(latest.createdAt)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="flex items-center gap-[16px] border-t border-post0-hair pt-[14px]">
        <div className="flex-1 min-w-0 flex flex-col gap-[2px] text-[13px]">
          <p className="font-[600]">{emailLabel}</p>
          <p className="text-post0-muted">
            {t(
              'seo_weekly_email_who',
              'Everyone in this workspace gets it, unless they turn it off for themselves.'
            )}
          </p>
        </div>
        <Switch
          on={tracker.emailEnabled}
          label={emailLabel}
          disabled={saving}
          onChange={toggleEmail}
        />
      </div>
      <div className="flex items-center gap-[16px] border-t border-post0-hair pt-[14px] mobile:flex-col mobile:items-stretch mobile:gap-[10px]">
        <div className="flex-1 min-w-0 flex flex-col gap-[2px] text-[13px] text-post0-muted">
          {outOfFree ? (
            <>
              <p role="status" className="font-[600] text-post0-ink">
                {credits.left
                  ? t(
                      'seo_weekly_free_short',
                      'Paused: your free credits do not cover a weekly check.'
                    )
                  : t(
                      'seo_weekly_free_used',
                      'Paused: your free credits are used up.'
                    )}
              </p>
              <div className="flex flex-wrap gap-[8px] py-[4px]">
                <UpgradeButton />
                <BuyCredits credits={credits} />
              </div>
            </>
          ) : tracker.pausedReason ? (
            <p role="status" className="font-[600] text-post0-ink">
              {t(
                'seo_weekly_paused',
                'Paused: not enough credits. It starts again when you have {{count}} credits.',
                { count: tracker.weeklyCredits }
              )}
            </p>
          ) : (
            <p>
              {t('seo_weekly_next', 'Next check: {{date}}', {
                date: seoDate(tracker.nextRunAt),
                interpolation: plain,
              })}
            </p>
          )}
          <p>
            {t('seo_weekly_uses', 'Uses up to {{count}} credits a week', {
              count: tracker.weeklyCredits,
            })}
          </p>
          <Problem text={error} />
        </div>
        <RowButton onClick={stop} disabled={stopping}>
          {t('seo_weekly_stop', 'Stop weekly check')}
        </RowButton>
      </div>
    </section>
  );
};

// on a finished check: repeat it every week, while nothing else is repeated
export const WeeklyStart: FC<{ check: SeoCheck }> = ({ check }) => {
  const t = useT();
  const fetch = useFetch();
  const { data, mutate } = useSeoOverview();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!data) {
    return null;
  }
  const title = t('seo_weekly_repeat', 'Check this every week');
  if (data.tracker) {
    return data.tracker.history.some((p) => p.checkId === check.id) ? (
      <Fold title={title} aside={t('seo_weekly_state_on', 'On')}>
        <p className="flex items-center gap-[6px] text-[14px] font-[600]">
          <Check size={16} aria-hidden />
          {t('seo_weekly_on', 'Weekly check is on')}
        </p>
      </Fold>
    ) : error ? (
      // why a start was refused stays, now that the one in its way is known of
      <Fold title={title} open>
        <Problem text={error} />
      </Fold>
    ) : null;
  }

  const questions = uniq(check.answers.map((answer) => answer.question)).length;
  const tracked = Math.min(questions, SEO_TRACKED_QUESTIONS);
  const assistants = check.summary.engines.length;
  const cost = tracked * assistants * data.cost.answer;
  const { left, monthly } = data.credits;
  // no start without one whole run's credits: monthly ones come back, free ones
  // never do
  const cannotPay = left < cost;

  const start = async () => {
    const failed = t(
      'seo_weekly_start_failed',
      'We could not start the weekly check. Try again.'
    );
    setStarting(true);
    setError(null);
    try {
      const response = await fetch('/seo/trackers', {
        method: 'POST',
        body: JSON.stringify({ checkId: check.id }),
      });
      if (!response.ok) {
        setError((await serverMessage(response)) || failed);
        // there is one this page has not heard of, and it has to be shown
        if (response.status === 409) {
          await mutate();
        }
        return;
      }
      await mutate();
    } catch {
      setError(failed);
    } finally {
      setStarting(false);
    }
  };

  return (
    <Fold title={title} aside={t('seo_weekly_state_off', 'Off')}>
      <div className="flex flex-col items-start gap-[8px] mobile:items-stretch">
        <Button
          className="font-[600]"
          loading={starting}
          disabled={cannotPay}
          onClick={start}
        >
          {t('seo_weekly_start', 'Start the weekly check')}
        </Button>
        <p className="text-[13px] text-post0-muted">
          {t(
            'seo_weekly_cost',
            '{{questions}} x {{assistants}}: up to {{credits}} a week.',
            {
              questions: t('seo_weekly_questions', '{{count}} questions', {
                count: tracked,
              }),
              assistants: t('seo_weekly_assistants', '{{count}} assistants', {
                count: assistants,
              }),
              credits: t('seo_cost_credits', '{{count}} credits', {
                count: cost,
              }),
              interpolation: plain,
            }
          )}
        </p>
        {questions > tracked && (
          <p className="text-[13px] text-post0-muted">
            {t(
              'seo_weekly_first_only',
              'Only your first {{count}} questions are tracked.',
              { count: tracked }
            )}
          </p>
        )}
        {!cannotPay && !monthly && (
          <p className="text-[13px] font-[600]">
            {t(
              'seo_weekly_free_runs_out',
              'Your free credits do not renew. The weekly check pauses when they run out.'
            )}
          </p>
        )}
        {cannotPay && (
          <Problem
            text={
              monthly
                ? t(
                    'seo_weekly_wait_renewal',
                    'A week uses {{count}} credits and you have {{left}}. You can start it when your monthly credits renew.',
                    { count: cost, left }
                  )
                : data.credits.canBuy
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
        )}
        {cannotPay && !monthly && (
          <div className="flex flex-wrap gap-[8px]">
            <UpgradeButton />
            <BuyCredits credits={data.credits} />
          </div>
        )}
        <Problem text={error} />
      </div>
    </Fold>
  );
};
