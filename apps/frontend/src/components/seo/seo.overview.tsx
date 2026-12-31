'use client';

import 'reflect-metadata';
import {
  Dispatch,
  RefObject,
  FC,
  FormEvent,
  ReactNode,
  SetStateAction,
  useEffect,
  useRef,
  useState,
} from 'react';
import clsx from 'clsx';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Button } from '@post0/react/form/button';
import { Input } from '@post0/react/form/input';
import {
  RowButton,
  Skeleton,
  Switch,
} from '@post0/frontend/components/design/primitives';
import {
  LoadSeoWebsiteDto,
  SeoChange,
  SeoMarket,
  SeoPaused,
  SeoPlanDetail,
  SeoTrends,
  SeoWebsiteLoaded,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import {
  useSeoAudits,
  useSeoCheck,
  useSeoOverview,
  useSeoPlan,
  useSeoTrends,
} from '@post0/frontend/components/seo/use.seo';
import {
  adviceOf,
  answerSteps,
  SeoAnswers,
} from '@post0/frontend/components/seo/seo.answers';
import {
  SeoFirstRun,
  SeoFirstVisit,
  useSeoFirstRun,
} from '@post0/frontend/components/seo/seo.first';
import {
  figure,
  SeoClosest,
  SeoMoreIdeas,
  SeoPlanResults,
  SeoPositions,
  SeoProblems,
  SeoQuestions,
} from '@post0/frontend/components/seo/seo.plan';
import {
  invalidFields,
  Problem,
  serverMessage,
} from '@post0/frontend/components/seo/seo.form';
import {
  LoadFailed,
  MarketSelect,
  marketLabel,
  MARKETS,
  seoDate,
} from '@post0/frontend/components/seo/seo.lookups';
import { useActionLabel } from '@post0/frontend/components/listening/use.listeners';
import { RowLink } from '@post0/frontend/components/seo/seo.insights';
import {
  lastWeek,
  plain,
  UpgradeButton,
  usePointsText,
} from '@post0/frontend/components/seo/seo.weekly';
import {
  BuyCredits,
  CreditsLeft,
} from '@post0/frontend/components/seo/seo.credits';

// the server dates a month at its first moment in UTC
const monthName = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const monthNumber = (value: string) => {
  const date = new Date(value);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
};

// a month in a sentence, with its year once it is a year old
const spoken = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    month: 'long',
    year:
      monthNumber(new Date().toISOString()) - monthNumber(value) < 12
        ? undefined
        : 'numeric',
    timeZone: 'UTC',
  });

const useTop10Change = () => {
  const t = useT();

  return ({ by, since }: SeoChange, recent: boolean) => {
    const count = Math.abs(by);
    const date = seoDate(since);
    if (recent) {
      if (!by) {
        return t(
          'seo_overview_top10_same',
          'Same number in the top 10 as last week'
        );
      }
      return by > 0
        ? t(
            'seo_overview_top10_more',
            '{{count}} more keywords in the top 10 than last week',
            { count }
          )
        : t(
            'seo_overview_top10_fewer',
            '{{count}} fewer keywords in the top 10 than last week',
            { count }
          );
    }
    if (!by) {
      return t(
        'seo_overview_top10_same_date',
        'Same number in the top 10 as on {{date}}',
        { date, interpolation: plain }
      );
    }
    return by > 0
      ? t(
          'seo_overview_top10_more_date',
          '{{count}} more keywords in the top 10 than on {{date}}',
          { count, date, interpolation: plain }
        )
      : t(
          'seo_overview_top10_fewer_date',
          '{{count}} fewer keywords in the top 10 than on {{date}}',
          { count, date, interpolation: plain }
        );
  };
};

// says so when the change does not cover the keywords the chart counts
const useTop10Text = () => {
  const t = useT();
  const moved = useTop10Change();

  return (
    change: NonNullable<SeoTrends['ranks']['change']['previous']>,
    recent: boolean
  ) =>
    change.partial
      ? t(
          'seo_overview_top10_partial',
          '{{change}}, of the keywords checked both times',
          { change: moved(change, recent), interpolation: plain }
        )
      : moved(change, recent);
};

// How a website's number moved, both months named: the newest one stored is not
// always the last one
const useSearchesText = () => {
  const t = useT();

  return (latest: string, { by, since }: SeoChange) => {
    const count = Math.abs(by);
    const values = {
      count,
      number: figure(count),
      latest: spoken(latest),
      month: spoken(since),
      interpolation: plain,
    };
    if (!by) {
      return t(
        'seo_overview_searches_same',
        'Same number of searches in {{latest}} as in {{month}}',
        values
      );
    }
    return by > 0
      ? t(
          'seo_overview_searches_more',
          '{{number}} more searches in {{latest}} than in {{month}}',
          values
        )
      : t(
          'seo_overview_searches_fewer',
          '{{number}} fewer searches in {{latest}} than in {{month}}',
          values
        );
  };
};

const useVisitsText = () => {
  const t = useT();

  return (latest: string, { by, since }: SeoChange) => {
    const count = Math.abs(by);
    const values = {
      count,
      number: figure(count),
      latest: spoken(latest),
      month: spoken(since),
      interpolation: plain,
    };
    if (!by) {
      return t(
        'seo_overview_visits_same',
        'Same estimated visits in {{latest}} as in {{month}}',
        values
      );
    }
    return by > 0
      ? t(
          'seo_overview_visits_more',
          '{{number}} more estimated visits in {{latest}} than in {{month}}',
          values
        )
      : t(
          'seo_overview_visits_fewer',
          '{{number}} fewer estimated visits in {{latest}} than in {{month}}',
          values
        );
  };
};

type Bar = { name: string; value: number; text: string };

// a number over time, its values also in words for those who cannot see bars
const Bars: FC<{ title: string; bars: Bar[]; max?: number }> = ({
  title,
  bars,
  max,
}) => {
  const t = useT();
  const top = max ?? Math.max(...bars.map((p) => p.value), 1);
  const first = bars[0];
  const last = bars[bars.length - 1];

  return (
    <div className="flex flex-col gap-[4px]">
      <div
        role="img"
        aria-label={t(
          'seo_overview_chart',
          '{{title}}, oldest first: {{values}}',
          {
            title,
            values: bars.map((p) => `${p.name}: ${p.text}`).join(', '),
            interpolation: plain,
          }
        )}
        className="flex items-end gap-[3px] h-[48px]"
      >
        {bars.map((bar, index) => (
          <span
            key={index}
            className={clsx(
              'flex-1 min-w-0 max-w-[28px] min-h-[4px] rounded-[3px]',
              bar === last ? 'bg-post0-ink' : 'bg-post0-muted'
            )}
            style={{ height: `${(bar.value / top) * 100}%` }}
          />
        ))}
      </div>
      <div
        aria-hidden="true"
        className="flex justify-between gap-[8px] text-[11px] text-post0-muted tabular-nums"
      >
        {bars.length > 1 && <span>{`${first.name}: ${first.text}`}</span>}
        <span className="ms-auto">{`${last.name}: ${last.text}`}</span>
      </div>
    </div>
  );
};

const Card: FC<{
  title: string;
  about?: string | null;
  // counts the times the plan or a tile asked for this card
  asked?: number;
  children: ReactNode;
}> = ({ title, about, asked, children }) => {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (asked) {
      ref.current?.focus({ preventScroll: true });
      ref.current?.scrollIntoView?.({ block: 'start' });
    }
  }, [asked]);

  return (
    <section
      ref={ref}
      tabIndex={asked ? -1 : undefined}
      aria-label={title}
      className="min-w-0 flex flex-col gap-[12px] bg-white border border-post0-line rounded-[12px] p-[18px] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
    >
      <div className="flex flex-col gap-[2px]">
        <h2 className="text-[15px] font-[600]">{title}</h2>
        {!!about && (
          <p className="text-[13px] text-post0-muted [overflow-wrap:anywhere]">
            {about}
          </p>
        )}
      </div>
      {children}
    </section>
  );
};

const Figure: FC<{ value: string; unit?: string }> = ({ value, unit }) => (
  <p className="flex flex-wrap items-baseline gap-[6px]">
    <span className="text-[40px] leading-[1] font-[700] tracking-[-0.03em] tabular-nums">
      {value}
    </span>
    {!!unit && <span className="text-[13px] text-post0-muted">{unit}</span>}
  </p>
);

// how it moved since the point before, and since the first one when that is
// further back
const Moved: FC<{ last: string; first?: string | null }> = ({
  last,
  first,
}) => (
  <div className="flex flex-col gap-[2px]">
    <p className="text-[14px] font-[600]">{last}</p>
    {!!first && <p className="text-[13px] text-post0-muted">{first}</p>}
  </div>
);

const Empty: FC<{ text: string }> = ({ text }) => (
  <p className="text-[13px] leading-[1.45] text-post0-muted">{text}</p>
);

// no weekly check is coming, and how to start it again
const Paused: FC<{ paused: SeoPaused; credits: SeoTrends['credits'] }> = ({
  paused,
  credits,
}) => {
  const t = useT();

  if (!paused) {
    return null;
  }

  return (
    <div className="flex flex-col items-start gap-[4px] text-[13px]">
      <p role="status" className="font-[600]">
        {t('seo_overview_paused', 'Paused: out of credits')}
      </p>
      <p className="text-post0-muted">
        {t(
          'seo_overview_paused_back',
          'It starts again when you have {{count}} credits.',
          { count: paused.weeklyCredits }
        )}
      </p>
      {credits.left < paused.weeklyCredits && (
        <div className="flex flex-wrap gap-[8px] py-[4px]">
          {!credits.monthly && <UpgradeButton />}
          <BuyCredits credits={credits} />
        </div>
      )}
    </div>
  );
};

const AiCard: FC<{
  ai: SeoTrends['ai'];
  credits: SeoTrends['credits'];
  questions: SeoPlanDetail['ai'] | undefined;
  asked: number;
}> = ({ ai: { brand, points, change, paused }, credits, questions, asked }) => {
  const t = useT();
  const moved = usePointsText();
  const title = t('seo_overview_ai', 'AI search score');
  const latest = points[points.length - 1];
  const open = t('seo_overview_ai_open', 'Open AI search');
  const percent = (score: number) =>
    t('seo_percent', '{{percent}}%', { percent: score });
  // the plan's answers are from a check run by hand
  const noWeekly = t('seo_overview_ai_no_weekly', 'No weekly check yet');

  return (
    <Card title={title} about={brand} asked={asked}>
      {latest ? (
        <>
          <Figure
            value={percent(latest.score)}
            unit={t('seo_overview_ai_unit', 'of AI answers named you')}
          />
          <Moved
            last={
              change.previous
                ? moved(
                    change.previous,
                    lastWeek(latest.date, change.previous.since)
                  )
                : t('seo_weekly_first', 'First week')
            }
            first={
              points.length > 2 && change.first
                ? moved(change.first, false)
                : null
            }
          />
          <Bars
            title={title}
            max={100}
            bars={points.map((p) => ({
              name: seoDate(p.date),
              value: p.score,
              text: percent(p.score),
            }))}
          />
        </>
      ) : (
        !paused && (
          <Empty
            text={
              brand
                ? t(
                    'seo_overview_ai_waiting',
                    'Your first score shows here after the next weekly check.'
                  )
                : questions
                ? noWeekly
                : t(
                    'seo_overview_ai_empty',
                    'Check what AI says about your brand, then turn on the weekly check to see your score over time.'
                  )
            }
          />
        )
      )}
      <SeoQuestions ai={questions} />
      <Paused paused={paused} credits={credits} />
      <div>
        <RowLink href="/seo?tab=ai">
          {latest || brand
            ? open
            : t('seo_overview_ai_start', 'Start with AI search')}
        </RowLink>
      </div>
    </Card>
  );
};

const RankCard: FC<{
  ranks: SeoTrends['ranks'];
  credits: SeoTrends['credits'];
  positions: SeoPlanDetail['ranks'] | undefined;
  asked: number;
}> = ({
  ranks: { domain, points, change, paused },
  credits,
  positions,
  asked,
}) => {
  const t = useT();
  const moved = useTop10Text();
  const title = t('seo_tab_ranks', 'Google rank');
  const latest = points[points.length - 1];

  return (
    <Card title={title} about={domain} asked={asked}>
      {latest ? (
        <>
          <div className="flex flex-col gap-[4px]">
            <Figure
              value={figure(latest.top10)}
              unit={t(
                'seo_overview_top10_of',
                'of {{count}} keywords in the top 10',
                { count: latest.checked }
              )}
            />
            <p className="text-[13px] text-post0-muted">
              {latest.averagePosition === null
                ? t('seo_overview_position_none', 'Not found in the top 30 yet')
                : latest.found < latest.checked
                ? t(
                    'seo_overview_position_found',
                    'Average position {{position}}, for {{found}} of {{count}} keywords found',
                    {
                      position: latest.averagePosition,
                      found: latest.found,
                      count: latest.checked,
                    }
                  )
                : t('seo_overview_position', 'Average position {{position}}', {
                    position: latest.averagePosition,
                  })}
            </p>
          </div>
          <Moved
            last={
              change.previous
                ? moved(
                    change.previous,
                    lastWeek(latest.date, change.previous.since)
                  )
                : t('seo_rank_track_first', 'First check')
            }
            first={
              points.length > 2 && change.first
                ? moved(change.first, false)
                : null
            }
          />
          <Bars
            title={t('seo_overview_top10_chart', 'Keywords in the top 10')}
            max={Math.max(...points.map((p) => p.checked), 1)}
            bars={points.map((p) => ({
              name: seoDate(p.date),
              value: p.top10,
              text: figure(p.top10),
            }))}
          />
        </>
      ) : (
        !paused && (
          <Empty
            text={
              domain
                ? t(
                    'seo_overview_ranks_waiting',
                    'Your first positions show here after the next weekly check.'
                  )
                : t(
                    'seo_overview_ranks_empty',
                    'Track your keywords on Google to see their positions over time.'
                  )
            }
          />
        )
      )}
      <SeoPositions ranks={positions} />
      <Paused paused={paused} credits={credits} />
      <div>
        <RowLink href="/seo?tab=ranks">
          {t('seo_overview_ranks_open', 'Open Google rank')}
        </RowLink>
      </div>
    </Card>
  );
};

const AuditCard: FC<{
  audit: SeoTrends['audit'];
  problems: SeoPlanDetail['audit'] | undefined;
}> = ({ audit: { domain, points, change }, problems }) => {
  const t = useT();
  const moved = usePointsText();
  const title = t('seo_overview_audit', 'Site check score');
  const latest = points[points.length - 1];

  return (
    <Card title={title} about={domain}>
      {latest ? (
        <>
          <Figure
            value={figure(latest.score)}
            unit={t('seo_overview_audit_unit', 'out of 100')}
          />
          {/* a check is run when the customer asks, so it is told by its day */}
          <Moved
            last={
              change.previous
                ? moved(change.previous, false)
                : t('seo_rank_track_first', 'First check')
            }
            first={
              points.length > 2 && change.first
                ? moved(change.first, false)
                : null
            }
          />
          <Bars
            title={title}
            max={100}
            bars={points.map((p) => ({
              name: seoDate(p.date),
              value: p.score,
              text: figure(p.score),
            }))}
          />
        </>
      ) : (
        <Empty
          text={t(
            'seo_overview_audit_empty',
            'Check every page of your website to see what to fix.'
          )}
        />
      )}
      <SeoProblems audit={problems} />
      <div>
        <RowLink href="/seo?tab=site">
          {t('seo_overview_audit_open', 'Open Site check')}
        </RowLink>
      </div>
    </Card>
  );
};

// the one call that is charged, from the form and from "Update now". `onUnread`
// is told with every press whether the list of searches could not be read
const useLoadWebsite = (
  onChanged: () => unknown,
  onUnread: (unread: SeoWebsiteLoaded['unread']) => void
) => {
  const t = useT();
  const fetch = useFetch();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // `history` asks for the past 12 months, which is paid for on its own
  const load = async (domain: string, market: SeoMarket, history = false) => {
    const failed = t(
      'seo_overview_load_numbers_failed',
      'We could not load your website numbers. Try again.'
    );
    setLoading(true);
    setError(null);
    onUnread(undefined);
    try {
      const response = await fetch(
        history ? '/seo/overview/site/history' : '/seo/overview/site',
        { method: 'POST', body: JSON.stringify({ domain, market }) }
      );
      if (response.ok) {
        onUnread(((await response.json()) as SeoWebsiteLoaded).unread);
      } else {
        setError((await serverMessage(response)) || failed);
      }
      // one that failed can still have moved the balance
      await onChanged();
      return response.ok;
    } catch {
      setError(failed);
      return false;
    } finally {
      setLoading(false);
    }
  };

  return { load, loading, error };
};

const Loading: FC<{ loading: boolean }> = ({ loading }) => {
  const t = useT();

  return loading ? (
    <p role="status" className="text-[13px] text-post0-muted">
      {t(
        'seo_overview_loading',
        'Loading your numbers. This can take up to a minute.'
      )}
    </p>
  ) : null;
};

// why the button is off, with the ways to more credits
const Short: FC<{ cost: number; credits: SeoTrends['credits'] }> = ({
  cost,
  credits,
}) => {
  const t = useT();

  if (credits.left >= cost) {
    return null;
  }

  return (
    <>
      <Problem
        text={t(
          'seo_overview_short',
          'This needs {{cost}} credits and you have {{left}}.',
          { cost, left: credits.left }
        )}
      />
      <div className="flex flex-wrap gap-[8px]">
        {!credits.monthly && <UpgradeButton />}
        <BuyCredits credits={credits} />
      </div>
    </>
  );
};

// the website and its country, with what loading it costs on the button
const LoadForm: FC<{
  website: SeoTrends['website'];
  credits: SeoTrends['credits'];
  busy: boolean;
  onChanged: () => unknown;
  onUnread: (unread: SeoWebsiteLoaded['unread']) => void;
  onLoaded: () => void;
  onCancel?: () => void;
}> = ({
  website,
  credits,
  busy,
  onChanged,
  onUnread,
  onLoaded,
  onCancel,
}) => {
  const t = useT();
  const { load, loading, error } = useLoadWebsite(onChanged, onUnread);
  const [typed, setTyped] = useState<string | null>(null);
  const [chosen, setChosen] = useState<SeoMarket | null>(null);
  const [tried, setTried] = useState(false);
  const { suggested, prices } = website;
  const domain = typed ?? suggested?.domain ?? '';
  const market = chosen ?? suggested?.market ?? 'us';
  const request = { domain, market };
  const invalid =
    tried && !!invalidFields(LoadSeoWebsiteDto, { ...request }).size;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (
      loading ||
      busy ||
      invalidFields(LoadSeoWebsiteDto, { ...request }).size
    ) {
      return;
    }
    if (await load(domain, market)) {
      onLoaded();
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-[10px]">
      <Input
        disableForm
        removeError
        name="website"
        label="Website"
        translationKey="seo_website"
        aria-label={t('seo_website', 'Website')}
        placeholder="example.com"
        inputMode="url"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={domain}
        onChange={(e) => setTyped(e.target.value)}
      />
      <MarketSelect markets={MARKETS} value={market} onChange={setChosen} />
      <Problem
        text={
          invalid &&
          t('seo_website_problem', 'Write a website like example.com.')
        }
      />
      <div className="flex flex-wrap items-center gap-[10px] mobile:flex-col mobile:items-stretch">
        <Button
          type="submit"
          className="font-[600]"
          loading={loading}
          disabled={busy || credits.left < prices.load}
        >
          {t('seo_overview_load', 'Load my numbers for {{count}} credits', {
            count: prices.load,
          })}
        </Button>
        {!!onCancel && (
          <RowButton onClick={onCancel} disabled={loading}>
            {t('cancel', 'Cancel')}
          </RowButton>
        )}
      </div>
      <p className="text-[13px] text-post0-muted">
        {busy
          ? t(
              'seo_overview_load_waiting',
              'The first check is loading these numbers. Wait for it.'
            )
          : t(
              'seo_overview_free_none',
              'You pay nothing if we find no numbers.'
            )}
      </p>
      <Loading loading={loading} />
      <Short cost={prices.load} credits={credits} />
      <Problem text={error} />
    </form>
  );
};

const Update: FC<{
  website: SeoTrends['website'];
  credits: SeoTrends['credits'];
  onChanged: () => unknown;
  onUnread: (unread: SeoWebsiteLoaded['unread']) => void;
  onChange: () => void;
}> = ({ website, credits, onChanged, onUnread, onChange }) => {
  const t = useT();
  const { load, loading, error } = useLoadWebsite(onChanged, onUnread);
  const { site, updatedAt, prices } = website;
  // one line for what the balance does not cover, the cheaper one first
  const wanted =
    credits.left < prices.load ? prices.load : prices.history ?? prices.load;

  return (
    <div className="flex flex-col gap-[8px]">
      {!!updatedAt && (
        <p className="text-[13px] text-post0-muted">
          {t('seo_overview_updated', 'Updated {{date}}', {
            date: seoDate(updatedAt),
            interpolation: plain,
          })}
        </p>
      )}
      <div className="flex flex-wrap gap-[10px]">
        <RowButton
          onClick={() => void load(site!.domain, site!.market)}
          disabled={loading || credits.left < prices.load}
        >
          {t('seo_overview_update', 'Update now for {{count}} credits', {
            count: prices.load,
          })}
        </RowButton>
        {prices.history !== null && (
          <RowButton
            onClick={() => void load(site!.domain, site!.market, true)}
            disabled={loading || credits.left < prices.history}
          >
            {t(
              'seo_overview_history',
              'Show the past 12 months for {{count}} credits',
              { count: prices.history }
            )}
          </RowButton>
        )}
        <RowButton onClick={onChange} disabled={loading}>
          {t('seo_overview_change_website', 'Change website')}
        </RowButton>
      </div>
      <Loading loading={loading} />
      <Short cost={wanted} credits={credits} />
      <Problem text={error} />
    </div>
  );
};

// why a weekly update that is on is not coming, or brought nothing. The card and
// the website tile say the same
const useWeeklyProblem = ({
  on,
  available,
  nextRunAt,
  skipped,
  skippedAt,
}: SeoTrends['website']['weekly']) => {
  const t = useT();

  if (!on) {
    return null;
  }
  if (!available) {
    return t(
      'seo_overview_weekly_held',
      'On hold: your weekly AI check and rank tracking are both off or paused.'
    );
  }
  if (skipped === 'credits') {
    return t(
      'seo_overview_weekly_skipped',
      'The last weekly update did not run: not enough credits. We try again in a week.'
    );
  }
  // an update that ran and brought nothing, said with when the next one is
  if (!skippedAt || !nextRunAt) {
    return null;
  }
  const missed = {
    date: seoDate(skippedAt),
    next: seoDate(nextRunAt),
    interpolation: plain,
  };
  if (skipped === 'failed') {
    return t(
      'seo_overview_weekly_failed',
      'Last update on {{date}} failed. We try again on {{next}}.',
      missed
    );
  }
  return skipped === 'no_numbers'
    ? t(
        'seo_overview_weekly_no_numbers',
        'Last update on {{date}} found no numbers for this website. We try again on {{next}}.',
        missed
      )
    : null;
};

// the update that is paid for every week, off until the customer turns it on
const Weekly: FC<{
  website: SeoTrends['website'];
  credits: SeoTrends['credits'];
  onChanged: () => unknown;
}> = ({ website: { weekly, prices }, credits, onChanged }) => {
  const problem = useWeeklyProblem(weekly);
  const t = useT();
  const fetch = useFetch();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = t('seo_overview_weekly', 'Update every week');
  const { on, available, nextRunAt, skipped, skippedAt } = weekly;
  // then the line that says so has the next date already
  const missed =
    !!skippedAt &&
    !!nextRunAt &&
    (skipped === 'failed' || skipped === 'no_numbers');

  const toggle = async () => {
    const failed = t(
      'seo_weekly_email_failed',
      'We could not save that. Try again.'
    );
    setSaving(true);
    setError(null);
    try {
      const response = await fetch('/seo/overview/site', {
        method: 'PUT',
        body: JSON.stringify({ weekly: !on }),
      });
      if (!response.ok) {
        setError((await serverMessage(response)) || failed);
        return;
      }
      await onChanged();
    } catch {
      setError(failed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-center gap-[16px] border-t border-post0-hair pt-[14px]">
      <div className="flex-1 min-w-0 flex flex-col items-start gap-[2px] text-[13px]">
        <p className="font-[600]">{label}</p>
        <p className="text-post0-muted">
          {t('seo_overview_weekly_uses', 'Uses {{count}} credits a week', {
            count: prices.load,
          })}
        </p>
        {!available ? (
          <p className="text-post0-muted">
            {problem ||
              t(
                'seo_overview_weekly_needs',
                'It runs with a weekly AI check or rank tracking. Turn one on first.'
              )}
          </p>
        ) : (
          on && (
            <>
              {!!problem && (
                <p role="status" className="font-[600]">
                  {problem}
                </p>
              )}
              {!!nextRunAt && !missed && (
                <p className="text-post0-muted">
                  {t('seo_overview_weekly_next', 'Next update: {{date}}', {
                    date: seoDate(nextRunAt),
                    interpolation: plain,
                  })}
                </p>
              )}
              {/* short of one update, the buttons above already offer these */}
              {skipped === 'credits' && credits.left >= prices.load && (
                <div className="flex flex-wrap gap-[8px] py-[4px]">
                  {!credits.monthly && <UpgradeButton />}
                  <BuyCredits credits={credits} />
                </div>
              )}
            </>
          )
        )}
        <Problem text={error} />
      </div>
      <Switch
        on={on}
        label={label}
        // off can always be chosen
        disabled={saving || (!on && !available)}
        onChange={toggle}
      />
    </div>
  );
};

const WebsiteCard: FC<{
  website: SeoTrends['website'];
  credits: SeoTrends['credits'];
  searches: SeoPlanDetail['searches'] | undefined;
  asked: number;
  // counts the times a step asked to look in another country
  country: number;
  // the first run is to load these, so no press here pays for them too
  busy: boolean;
  onChanged: () => unknown;
}> = ({
  website,
  credits,
  searches: closest,
  asked,
  country,
  busy,
  onChanged,
}) => {
  const t = useT();
  const searches = useSearchesText();
  const visits = useVisitsText();
  const [changing, setChanging] = useState(false);
  useEffect(() => {
    if (country) {
      setChanging(true);
    }
  }, [country]);
  // held here: the form it can come from is gone once the numbers are in
  const [unread, setUnread] = useState<SeoWebsiteLoaded['unread']>();
  const { site, points, change, enabled } = website;
  const latest = points[points.length - 1];
  const searchesTitle = t('seo_overview_searches', 'Searches you show up for');
  const visitsTitle = t('seo_overview_visits', 'Estimated visits a month');
  const metrics = [
    {
      key: 'keywords' as const,
      title: searchesTitle,
      moved: searches,
    },
    { key: 'visits' as const, title: visitsTitle, moved: visits },
  ];

  return (
    <Card
      title={t('seo_overview_website', 'Your website on Google')}
      about={site && `${site.domain} · ${marketLabel(site.market)}`}
      asked={asked}
    >
      {latest ? (
        <>
          {metrics.map(({ key, title, moved }) => {
            const { previous, first } = change[key];
            return (
              <div key={key} className="flex flex-col gap-[8px]">
                <div className="flex flex-col gap-[4px]">
                  <p className="text-[13px] text-post0-muted">{title}</p>
                  <Figure value={figure(latest[key])} />
                </div>
                <Moved
                  last={
                    previous
                      ? moved(latest.month, previous)
                      : t(
                          'seo_overview_first_month',
                          'No earlier month to compare with yet'
                        )
                  }
                  first={
                    points.length > 2 && first
                      ? moved(latest.month, first)
                      : null
                  }
                />
                <Bars
                  title={title}
                  bars={points.map((p) => ({
                    name: monthName(p.month),
                    value: p[key],
                    text: figure(p[key]),
                  }))}
                />
              </div>
            );
          })}
          {[
            latest.top3,
            latest.from4To10,
            latest.from11To20,
            latest.from21To100,
          ].every((count) => count !== null) && (
            <p className="text-[13px] text-post0-muted">
              {t(
                'seo_overview_buckets',
                'Top 3: {{top3}} · 4 to 10: {{from4}} · 11 to 20: {{from11}} · 21 to 100: {{from21}}',
                {
                  top3: figure(latest.top3!),
                  from4: figure(latest.from4To10!),
                  from11: figure(latest.from11To20!),
                  from21: figure(latest.from21To100!),
                  interpolation: plain,
                }
              )}
            </p>
          )}
          <p className="text-[13px] text-post0-muted">
            {t(
              'seo_overview_estimate',
              'Estimated visits from Google a month. An estimate from search positions, not your real traffic.'
            )}
          </p>
          <SeoClosest searches={closest} unread={unread} />
        </>
      ) : (
        <Empty
          text={t(
            'seo_overview_website_empty',
            'See how many Google searches your website shows up for, how many visits that may bring, and which searches are nearest page 1.'
          )}
        />
      )}
      {!enabled ? (
        <Empty
          text={t(
            'seo_overview_unavailable',
            'Website numbers cannot be updated right now.'
          )}
        />
      ) : !latest || changing ? (
        <LoadForm
          website={website}
          credits={credits}
          busy={busy}
          onChanged={onChanged}
          onUnread={setUnread}
          onLoaded={() => setChanging(false)}
          onCancel={latest ? () => setChanging(false) : undefined}
        />
      ) : (
        <Update
          website={website}
          credits={credits}
          onChanged={onChanged}
          onUnread={setUnread}
          onChange={() => setChanging(true)}
        />
      )}
      {!!site && (
        <Weekly website={website} credits={credits} onChanged={onChanged} />
      )}
    </Card>
  );
};

// one number with the line that says how it moved
const Tile: FC<{
  title: string;
  value?: string;
  unit?: string;
  line?: string | null;
  notice?: string | null;
  paused?: SeoPaused;
  // opens the card that says what a pause needs
  onPaused?: () => void;
}> = ({ title, value, unit, line, notice, paused, onPaused }) => {
  const t = useT();
  const label = useActionLabel(title);
  const restart = t('seo_overview_paused_how', 'How to restart');

  return (
    <li className="min-w-0 flex flex-col gap-[6px] bg-white border border-post0-line rounded-[12px] p-[14px] [overflow-wrap:anywhere]">
      <h3 className="text-[13px] text-post0-muted">{title}</h3>
      {value !== undefined && (
        <p className="text-[28px] leading-[1] font-[700] tracking-[-0.02em] tabular-nums">
          {value}
        </p>
      )}
      {!!unit && (
        <p className="text-[12px] leading-[1.4] text-post0-muted">{unit}</p>
      )}
      {!!line && <p className="text-[13px] leading-[1.4]">{line}</p>}
      {!!notice && (
        <p className="text-[13px] leading-[1.4] font-[600]">{notice}</p>
      )}
      {!!paused && (
        <>
          <p className="text-[13px] font-[600]">
            {t('seo_overview_paused', 'Paused: out of credits')}
          </p>
          <RowButton
            className="self-start mt-auto"
            aria-label={label(restart)}
            onClick={onPaused}
          >
            {restart}
          </RowButton>
        </>
      )}
    </li>
  );
};

// the four numbers, each with what the cards say about its latest move
const Numbers: FC<{
  data: SeoTrends;
  questions: SeoPlanDetail['ai'] | undefined;
  onShow: (card: keyof typeof NOT_ASKED) => void;
}> = ({ data: { ai, ranks, website, audit }, questions, onShow }) => {
  const t = useT();
  const weekly = useWeeklyProblem(website.weekly);
  const points = usePointsText();
  const top10 = useTop10Text();
  const searches = useSearchesText();
  const title = t('seo_plan_numbers', 'Your numbers');
  const score = ai.points[ai.points.length - 1];
  const rank = ranks.points[ranks.points.length - 1];
  const site = website.points[website.points.length - 1];
  const check = audit.points[audit.points.length - 1];
  const notChecked = t('seo_plan_not_checked', 'Not checked yet');
  const waiting = t(
    'seo_plan_waiting',
    'First numbers after the next weekly check'
  );
  const first = t('seo_rank_track_first', 'First check');

  return (
    <section aria-label={title} className="flex flex-col gap-[10px]">
      <h2 className="px-[4px] text-[15px] font-[600]">{title}</h2>
      <ul className="grid grid-cols-2 gap-[10px]">
        <Tile
          title={t('seo_overview_ai', 'AI search score')}
          value={
            score && t('seo_percent', '{{percent}}%', { percent: score.score })
          }
          unit={score && t('seo_overview_ai_unit', 'of AI answers named you')}
          line={
            score
              ? ai.change.previous
                ? points(
                    ai.change.previous,
                    lastWeek(score.date, ai.change.previous.since)
                  )
                : t('seo_weekly_first', 'First week')
              : ai.paused
              ? null
              : ai.brand
              ? waiting
              : questions
              ? t('seo_overview_ai_no_weekly', 'No weekly check yet')
              : notChecked
          }
          paused={ai.paused}
          onPaused={() => onShow('ai')}
        />
        <Tile
          title={t('seo_tab_ranks', 'Google rank')}
          value={rank && figure(rank.top10)}
          unit={
            rank &&
            t('seo_overview_top10_of', 'of {{count}} keywords in the top 10', {
              count: rank.checked,
            })
          }
          line={
            rank
              ? ranks.change.previous
                ? top10(
                    ranks.change.previous,
                    lastWeek(rank.date, ranks.change.previous.since)
                  )
                : first
              : ranks.paused
              ? null
              : ranks.domain
              ? waiting
              : t('seo_plan_not_tracked', 'No keywords tracked yet')
          }
          paused={ranks.paused}
          onPaused={() => onShow('ranks')}
        />
        <Tile
          title={t('seo_plan_searches', 'Searches on Google')}
          value={site && figure(site.keywords)}
          unit={
            site &&
            t('seo_plan_visits', 'About {{number}} visits a month (estimate)', {
              count: site.visits,
              number: figure(site.visits),
              interpolation: plain,
            })
          }
          line={
            site
              ? website.change.keywords.previous
                ? searches(site.month, website.change.keywords.previous)
                : t(
                    'seo_overview_first_month',
                    'No earlier month to compare with yet'
                  )
              : t('seo_plan_not_loaded', 'Not loaded yet')
          }
          notice={weekly}
        />
        <Tile
          title={t('seo_overview_audit', 'Site check score')}
          value={check && figure(check.score)}
          unit={check && t('seo_overview_audit_unit', 'out of 100')}
          line={
            check
              ? audit.change.previous
                ? points(audit.change.previous, false)
                : first
              : notChecked
          }
        />
      </ul>
    </section>
  );
};

// counts the times each card was asked for, which moves focus to it
const NOT_ASKED = { ai: 0, ranks: 0, website: 0, country: 0 };

// Three questions and their answers, the numbers and tools one press away. A
// workspace with nothing checked is asked for its website and nothing else
export const SeoTrendCards: FC<{
  run: SeoFirstRun | null;
  setRun: Dispatch<SetStateAction<SeoFirstRun | null>>;
  // false once the whole page is left, not just this tab of it
  mounted: RefObject<boolean>;
}> = ({ run, setRun, mounted }) => {
  const t = useT();
  const { data, error, mutate } = useSeoTrends();
  const { data: plan, error: planError, mutate: mutatePlan } = useSeoPlan();
  const {
    data: checks,
    error: checksError,
    mutate: mutateChecks,
  } = useSeoOverview();
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState(NOT_ASKED);
  const verdicts = plan?.verdicts;
  // The answers of a running check are fetched when it is read, and a website
  // check that was cut off is closed when the list is. Each is polled only
  // while its data is read here, and one that is over is in the plan at once
  const { data: check } = useSeoCheck(
    verdicts?.ai.kind === 'checking' ? verdicts.ai.checkId : null
  );
  const { data: audits } = useSeoAudits(verdicts?.site.kind === 'checking');
  const collected = !!check && check.status !== 'running';
  const listed = !!audits && !audits.audits.some((p) => p.status === 'running');
  useEffect(() => {
    if (collected || listed) {
      void mutatePlan();
    }
  }, [collected, listed, mutatePlan]);
  const begin = useSeoFirstRun(
    setRun,
    () => Promise.all([mutatePlan(), mutate(), mutateChecks()]),
    mounted
  );
  // what finished shows in the numbers too
  const state =
    verdicts &&
    `${verdicts.ai.kind} ${verdicts.google.kind} ${verdicts.site.kind}`;
  const before = useRef(state);
  useEffect(() => {
    if (before.current && before.current !== state) {
      void mutate();
    }
    before.current = state;
  }, [state, mutate]);

  if (!data || (!plan && !planError)) {
    return error ? (
      <LoadFailed
        text={t('seo_overview_load_failed', 'Could not load the overview.')}
        onRetry={() => mutate()}
      />
    ) : (
      <div className="flex flex-col gap-[16px]" aria-busy="true">
        <Skeleton className="h-[40px]" />
        <Skeleton className="h-[240px] rounded-[12px]" />
      </div>
    );
  }

  if (verdicts && !verdicts.started && !run?.step) {
    // the button cannot say its price without it
    if (checksError && !checks) {
      return (
        <LoadFailed
          text={t('seo_overview_load_failed', 'Could not load the overview.')}
          onRetry={() => mutateChecks()}
        />
      );
    }
    return (
      <SeoFirstVisit
        data={data}
        verdicts={verdicts}
        checks={checks}
        problems={run?.skipped}
        onStart={begin}
      />
    );
  }

  const toggle = () => {
    setAsked(NOT_ASKED);
    setOpen(!open);
  };
  const show = (card: keyof typeof NOT_ASKED, otherCountry?: boolean) => {
    setOpen(true);
    setAsked({
      ...asked,
      [card]: asked[card] + 1,
      ...(otherCountry && { country: asked.country + 1 }),
    });
  };
  // the advice that is not the step of an answer
  const steps = plan && Object.values(answerSteps(plan, run?.waiting));
  const ideas = plan
    ? adviceOf(plan).filter((p) => !steps!.some((step) => step?.key === p.key))
    : [];
  const tools = [
    ['ai', t('seo_tab_ai', 'AI search')],
    ['keywords', t('seo_tab_keywords', 'Keyword ideas')],
    ['ranks', t('seo_tab_ranks', 'Google rank')],
    ['site', t('seo_tab_site', 'Site check')],
  ];

  return (
    <>
      {plan ? (
        <SeoAnswers
          plan={plan}
          run={run}
          onChanged={() => mutatePlan()}
          onShowWebsite={(otherCountry) => show('website', otherCountry)}
        />
      ) : (
        <LoadFailed
          text={t('seo_plan_load_failed', 'Could not load your plan.')}
          onRetry={() => mutatePlan()}
        />
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className="self-start min-h-[44px] text-[14px] font-[600] text-post0-muted underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
      >
        {open
          ? t('seo_three_hide_all', 'Hide all tools and numbers')
          : t('seo_three_see_all', 'See all tools and numbers')}
      </button>
      {open && (
        <>
          <CreditsLeft credits={data.credits} />
          <nav
            aria-label={t('seo_tabs', 'SEO tools')}
            className="flex flex-wrap gap-[8px]"
          >
            {tools.map(([tab, name]) => (
              <RowLink key={tab} href={`/seo?tab=${tab}`}>
                {name}
              </RowLink>
            ))}
          </nav>
          {!!plan && (
            <>
              <SeoMoreIdeas
                items={ideas}
                onChanged={() => mutatePlan()}
                onShowWebsite={(otherCountry) => show('website', otherCountry)}
              />
              <SeoPlanResults
                results={plan.done}
                onChanged={() => mutatePlan()}
              />
            </>
          )}
          <Numbers data={data} questions={plan?.detail.ai} onShow={show} />
          <div className="grid grid-cols-2 items-start gap-[16px] mobile:grid-cols-1">
            <AiCard
              ai={data.ai}
              credits={data.credits}
              questions={plan?.detail.ai}
              asked={asked.ai}
            />
            <RankCard
              ranks={data.ranks}
              credits={data.credits}
              positions={plan?.detail.ranks}
              asked={asked.ranks}
            />
            <WebsiteCard
              website={data.website}
              credits={data.credits}
              searches={plan?.detail.searches}
              asked={asked.website}
              country={asked.country}
              busy={!!run?.waiting.includes('google')}
              onChanged={() => Promise.all([mutate(), mutatePlan()])}
            />
            <AuditCard audit={data.audit} problems={plan?.detail.audit} />
          </div>
        </>
      )}
    </>
  );
};
