// The rules of the plan on the SEO Overview, over what the workspace already
// has stored. Nothing here asks a provider or a model, so both are tested on
// their own
import dayjs from 'dayjs';
import {
  difference,
  findLast,
  intersection,
  orderBy,
  uniq,
  uniqBy,
} from 'lodash';
import { SCORE_BANDS } from '@post0/helpers/utils/score.bands';
import { brandKey } from '@post0/nestjs-libraries/database/prisma/seo/seo.matching';
import {
  bare,
  insights,
  ReadAnswer,
  scoreOf,
  tally,
  told,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.summary';
import {
  SEO_AUDIT_KINDS,
  SEO_RANK_DEPTH,
  SeoAiVerdict,
  SeoAuditIssue,
  SeoAuditReport,
  SeoGoogleVerdict,
  SeoMarket,
  SeoPlan,
  SeoPlanAction,
  SeoPlanDetail,
  SeoPlanItem,
  SeoPlanMetric,
  SeoPlanResult,
  SeoPlanSource,
  SeoPlanUnmeasured,
  SeoSiteVerdict,
  SeoTrackedKeyword,
  SeoVerdicts,
  SeoWebsiteNumbers,
  SeoWebsiteSearch,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

// advice marked done stays out of the plan this long
export const PLAN_HIDDEN_WEEKS = 4;
// and how it went is shown this long. Older than that, only the latest few
export const PLAN_SHOWN_WEEKS = 8;
const RESULTS_SHOWN = 5;
// what was measured longer ago says nothing about the customer now
const FRESH_WEEKS = 5;

const NEXT = 3;
const MORE = 5;
// the first page of Google, and how far behind it a search is still close
const PAGE_ONE = 10;
const PAGE_THREE = 30;
// places lost on Google from which a keyword on any page is worth winning back
const FALL = 3;
// searches a month from which a keyword is too big to start with
const BIG_SEARCH = 1000;
// pages the website check could not read, which says nothing to fix
const NOT_A_FIX = ['busy', 'not_checked', 'closed'];

// The biggest effect first. Advice read from the workspace's own numbers comes
// before setting something up
const SCORES: Record<SeoPlanAction['kind'], number> = {
  compare: 90,
  rank_fell: 85,
  page_two: 80,
  fix_site: 75,
  rank_low: 70,
  answer: 65,
  other_country: 60,
  easier: 50,
  start_ai: 40,
  update_website: 35,
  load_website: 35,
  start_ranks: 30,
  start_audit: 25,
};
// a warning of the website check matters less than a problem
const WARNING = 15;

const SOURCES: Record<SeoPlanAction['kind'], SeoPlanSource> = {
  compare: 'ai',
  answer: 'ai',
  start_ai: 'ai',
  rank_fell: 'google',
  rank_low: 'google',
  page_two: 'google',
  easier: 'google',
  update_website: 'google',
  other_country: 'google',
  load_website: 'google',
  start_ranks: 'google',
  fix_site: 'site',
  start_audit: 'site',
};

const METRICS: Partial<Record<SeoPlanAction['kind'], SeoPlanMetric>> = {
  compare: 'ai_score',
  answer: 'ai_score',
  start_ai: 'ai_score',
  rank_fell: 'position',
  rank_low: 'position',
  page_two: 'position',
  easier: 'position',
  fix_site: 'pages',
};

type Answer = Pick<ReadAnswer, 'question' | 'status' | 'brands' | 'others'> & {
  engine: string;
};

// what an AI score was made of when it was marked done
type PlanBasis = { brand: string; answers: Omit<Answer, 'others'>[] };

// a website check that finished, with the pages it read
type SiteCheck = {
  domain: string;
  date: Date;
  issues: SeoAuditIssue[];
  total?: number;
};

// the searches of a website by where they are on Google, when last counted
type Counts = Omit<SeoWebsiteNumbers, 'visits'> & { measuredAt: Date };

export type PlanEvidence = {
  ai: {
    // a weekly check runs
    tracking: boolean;
    // the one weekly check is about another website, so none can start here
    elsewhere?: boolean;
    run: {
      checkId: string;
      brand: string;
      date: Date;
      answers: Answer[];
    } | null;
  };
  ranks: {
    tracking: boolean;
    domain: string | null;
    market: SeoMarket | null;
    checkedAt: Date | null;
    rows: SeoTrackedKeyword[];
  };
  // null before the website's numbers were loaded
  website: {
    domain: string;
    market: SeoMarket;
    // when its numbers were read, and what they counted
    measuredAt?: Date | null;
    numbers?: Counts | null;
    listedAt: Date | null;
    searches: SeoWebsiteSearch[];
  } | null;
  // the website check the advice is read from, null before one finished
  audit: SiteCheck | null;
  // the newest cut short check of that website since it, which is all there is
  // once it is too old
  cut?: SiteCheck | null;
  // the newest check of each website that read all it set out to. Only those
  // can say a problem is gone
  wholeAudits: SiteCheck[];
  auditRunning: boolean;
  // searches a month of keywords looked up before, by `market:keyword` in lower
  // case
  volumes: Map<string, number>;
};

export type PlanDoneRow = {
  id: string;
  key: string;
  action: string;
  metric: string | null;
  value: number | null;
  valueAt: Date | null;
  // JSON PlanBasis, for an AI score only
  basis: string | null;
  doneAt: Date;
};

// advice about one search Google shows the website for below page 1
export const pageTwoKey = (domain: string, market: string, keyword: string) =>
  `page_two:${domain}:${market}:${keyword}`;

const keyOf = (p: SeoPlanAction) => {
  switch (p.kind) {
    case 'compare':
      return `compare:${brandKey(p.rival)}`;
    case 'answer':
      return `answer:${p.question}`;
    case 'page_two':
      return pageTwoKey(p.domain, p.market, p.keyword);
    case 'rank_fell':
    case 'rank_low':
    case 'easier':
      return `${p.kind}:${p.domain}:${p.market}:${p.keyword.toLowerCase()}`;
    case 'fix_site':
      return `fix_site:${bare(p.domain)}:${p.issue}`;
    case 'other_country':
      return `other_country:${bare(p.domain)}:${p.market}`;
    default:
      return p.kind;
  }
};

const itemOf = (action: SeoPlanAction): SeoPlanItem => ({
  ...action,
  key: keyOf(action),
  source: SOURCES[action.kind],
});

const scoreFor = (p: SeoPlanAction) =>
  SCORES[p.kind] -
  (p.kind === 'fix_site' && p.severity === 'warning' ? WARNING : 0);

// a search is a keyword of one website in one country
const searchOf = (p: SeoPlanAction) =>
  'keyword' in p ? `${p.domain}:${p.market}:${p.keyword.toLowerCase()}` : null;

export const metricOf = (p: SeoPlanAction) =>
  // a problem of the website as a whole has no number of pages
  p.kind === 'fix_site' && !p.pages ? null : METRICS[p.kind] ?? null;

// what each answer named, over the answered ones
const addUp = (brand: string, answers: Answer[]) =>
  insights(
    answers.map((a) => ({ ...a, citations: [] })),
    { brand, domain: '' },
    []
  );

const aiActions = ({ tracking, elsewhere, run }: PlanEvidence['ai']) => {
  const heard = !!run?.answers.some((p) => p.status === 'answered');
  // a check nobody answered is not one to repeat every week
  const unheard = !!run?.answers.length && !heard;
  // where no weekly check is to start, a check by hand still is while nothing
  // was heard lately
  const actions: SeoPlanAction[] = !(tracking || elsewhere)
    ? [{ kind: 'start_ai', checkId: unheard ? null : run?.checkId ?? null }]
    : heard
    ? []
    : [{ kind: 'start_ai', checkId: null }];
  if (!run) {
    return actions;
  }

  const { brands, gaps } = addUp(run.brand, run.answers);
  const { answered, named } = tally(run.answers);
  // named in twice as many answers as the customer, and in 2 more at least
  const ahead = brands.filter(
    (p) => p.kind !== 'own' && p.count >= 2 * named && p.count - named >= 2
  );
  const rival = ahead.find((p) => p.kind === 'listed') ?? ahead[0];
  if (rival) {
    actions.push({
      kind: 'compare',
      brand: run.brand,
      rival: rival.name,
      rivalCount: rival.count,
      ownCount: named,
      answered,
    });
  }
  // those where others were named come first
  for (const gap of orderBy(gaps, (p) => p.brands?.length ?? 0, 'desc').slice(
    0,
    2
  )) {
    actions.push({
      kind: 'answer',
      brand: run.brand,
      question: gap.question,
      instead: gap.brands,
    });
  }
  return actions;
};

const googleActions = (
  { ranks, website, volumes }: PlanEvidence,
  since: Date
) => {
  const actions: SeoPlanAction[] = [];
  const domain = ranks.domain!;
  const market = ranks.market!;
  // past the depth checked counts as one place below it
  const place = (position: number | null | undefined) =>
    position ?? SEO_RANK_DEPTH + 1;

  const lost = (p: SeoTrackedKeyword) =>
    place(p.current!.position) - p.previous!.position!;
  const leftPageOne = (p: SeoTrackedKeyword) =>
    p.previous!.position! <= PAGE_ONE && place(p.current!.position) > PAGE_ONE;
  const fell = ranks.rows.filter(
    (p) =>
      p.change === 'down' &&
      typeof p.previous?.position === 'number' &&
      (lost(p) >= FALL || leftPageOne(p))
  );
  for (const row of orderBy(fell, [leftPageOne, lost], ['desc', 'desc']).slice(
    0,
    2
  )) {
    actions.push({
      kind: 'rank_fell',
      keyword: row.keyword,
      domain,
      market,
      previous: row.previous!.position!,
      position: row.current!.position,
      checkedAt: row.current!.date,
    });
  }

  const low = ranks.rows.filter(
    (p) => p.current?.status === 'ranked' && p.current.position! > PAGE_ONE
  );
  for (const row of orderBy(low, (p) => p.current!.position).slice(0, 2)) {
    actions.push({
      kind: 'rank_low',
      keyword: row.keyword,
      domain,
      market,
      position: row.current!.position!,
      checkedAt: row.current!.date,
    });
  }

  // a keyword the rank check could tell about is not given the position the
  // list of the same website and country has for it, which can differ
  const checked =
    website?.domain === domain && website.market === market
      ? ranks.rows.flatMap(({ keyword, current }) =>
          current && current.status !== 'failed' && told(current)
            ? [keyword.toLowerCase()]
            : []
        )
      : [];
  const near = (website?.searches ?? []).filter(
    (p) => p.position > PAGE_ONE && p.position <= PAGE_THREE
  );
  const most = Math.max(0, ...near.map((p) => p.volume));
  const onlyMost = near.filter((p) => p.volume === most).length === 1;
  const close = near.filter(
    (p) => !checked.includes(p.keyword.toLowerCase())
  );
  for (const { keyword, position, volume } of orderBy(
    close,
    'volume',
    'desc'
  ).slice(0, 3)) {
    actions.push({
      kind: 'page_two',
      keyword,
      domain: website!.domain,
      market: website!.market,
      position,
      volume,
      listedAt: website!.listedAt!.toISOString(),
      mostSearched: onlyMost && !!most && volume === most,
    });
  }

  const hard = ranks.rows.flatMap(({ keyword, current }) => {
    const volume = volumes.get(`${market}:${keyword.toLowerCase()}`) ?? 0;
    return current?.status === 'not_ranked' &&
      !current.unread &&
      volume >= BIG_SEARCH
      ? [{ keyword, volume, checkedAt: current.date }]
      : [];
  });
  for (const found of orderBy(hard, 'volume', 'desc').slice(0, 1)) {
    actions.push({ kind: 'easier', domain, market, ...found });
  }

  if (!website) {
    actions.push({ kind: 'load_website' });
  } else if (website.measuredAt && website.measuredAt < since) {
    actions.push({
      kind: 'update_website',
      domain: website.domain,
      measuredAt: website.measuredAt.toISOString(),
    });
  } else if (
    website.numbers?.keywords === 0 &&
    !(
      domain &&
      bare(domain) === bare(website.domain) &&
      ranks.rows.some((p) => p.current?.status === 'ranked')
    )
  ) {
    actions.push({
      kind: 'other_country',
      domain: website.domain,
      market: website.market,
    });
  }
  if (!ranks.tracking) {
    actions.push({ kind: 'start_ranks' });
  }
  return actions;
};

// pages the check read and was refused, which have nothing to fix
const refusedOf = (issues: SeoAuditIssue[]) => {
  const urls = (some: SeoAuditIssue[]) =>
    some.flatMap((p) => p.pages.map(({ url }) => url));
  const fixable = urls(issues.filter((p) => !NOT_A_FIX.includes(p.kind)));
  return difference(urls(issues.filter((p) => p.kind === 'closed')), fixable)
    .length;
};

// every page read asks search engines to leave it out
const isHidden = (issues: SeoAuditIssue[], total = 0) => {
  const hidden = issues.find((p) => p.kind === 'noindex')?.pages.length ?? 0;
  return hidden > 0 && total > 0 && hidden >= total - refusedOf(issues);
};

// what hides the whole website first, then problems, then the ones on the most
// pages
const problemsOf = ({ issues, total }: SiteCheck) => {
  const hidden = (kind: SeoAuditIssue['kind']) =>
    kind === 'noindex' && isHidden(issues, total);
  return orderBy(
    issues
      .filter((p) => !NOT_A_FIX.includes(p.kind))
      .map(({ kind, pages }) => ({
        issue: kind,
        severity: hidden(kind)
          ? ('problem' as const)
          : SEO_AUDIT_KINDS[kind].severity,
        pages: pages.length,
      })),
    [(p) => hidden(p.issue), (p) => p.severity === 'problem', 'pages'],
    ['desc', 'desc', 'desc']
  );
};

const siteActions = ({
  audit,
  auditRunning,
}: PlanEvidence): SeoPlanAction[] => {
  if (!audit) {
    return auditRunning ? [] : [{ kind: 'start_audit' }];
  }
  return problemsOf(audit)
    .slice(0, 3)
    .map((p) => ({
      kind: 'fix_site',
      domain: audit.domain,
      checkedAt: audit.date.toISOString(),
      ...p,
    }));
};

const countOf = (position: number) =>
  position <= 3
    ? 'top3'
    : position <= PAGE_ONE
    ? 'from4To10'
    : position <= 20
    ? 'from11To20'
    : 'from21To100';

// A load whose list failed keeps the older one. A search it has in a place the
// newer counts say is empty is no longer there
const stillListed = ({
  searches,
  listedAt,
  numbers,
}: {
  searches: SeoWebsiteSearch[];
  listedAt: Date | null;
  numbers?: Counts | null;
}) =>
  !numbers || !listedAt || numbers.measuredAt < listedAt
    ? searches
    : searches.filter((p) => numbers[countOf(p.position)] !== 0);

// what was measured before this is too old to speak of the customer
const freshSince = (now: Date) =>
  dayjs(now).subtract(FRESH_WEEKS, 'week').toDate();

// Advice speaks of the customer now. It is read only from what was measured
// lately, and from a rank check run by hand only when it is of the website
// followed
const speaking = (evidence: PlanEvidence, now: Date): PlanEvidence => {
  const since = freshSince(now);
  const stale = (date?: Date | null) => !date || date < since;
  const { ai, ranks, website, audit, cut } = evidence;
  const foreign =
    !ranks.tracking &&
    !!website &&
    !!ranks.domain &&
    bare(ranks.domain) !== bare(website.domain);

  return {
    ...evidence,
    ai:
      ai.run && stale(ai.run.date)
        ? { ...ai, run: { ...ai.run, answers: [] } }
        : ai,
    ranks: foreign || stale(ranks.checkedAt) ? { ...ranks, rows: [] } : ranks,
    website: website && {
      ...website,
      searches: stale(website.listedAt) ? [] : stillListed(website),
    },
    audit:
      audit && stale(audit.date)
        ? cut && !stale(cut.date)
          ? cut
          : null
        : audit,
  };
};

// every action the stored data supports, the biggest effect first
export const planCandidates = (evidence: PlanEvidence, now: Date) => {
  const current = speaking(evidence, now);
  const items = orderBy(
    [
      ...aiActions(current.ai),
      ...googleActions(current, freshSince(now)),
      ...siteActions(current),
    ].map(itemOf),
    scoreFor,
    'desc'
  );
  // one advice for one search
  return uniqBy(items, (p) => searchOf(p) ?? p.key);
};

// what was marked done lately stays out
const openOf = (
  candidates: SeoPlanItem[],
  done: PlanDoneRow[],
  now: Date
) => {
  const since = dayjs(now).subtract(PLAN_HIDDEN_WEEKS, 'week').toDate();
  const recent = done.filter((p) => p.doneAt >= since);
  const keys = recent.map((p) => p.key);
  const searches = recent.flatMap((p) => searchOf(JSON.parse(p.action)) ?? []);
  return candidates.filter(
    (p) => !keys.includes(p.key) && !searches.includes(searchOf(p)!)
  );
};

// the step under each of the three answers, from what is known of the website
// they are about
export const planSteps = (
  evidence: PlanEvidence,
  done: PlanDoneRow[],
  now: Date
): SeoPlan['steps'] =>
  Object.fromEntries(
    uniqBy(openOf(planCandidates(evidence, now), done, now), 'source').map(
      (p) => [p.source, p]
    )
  );

// The 3 to show: the best of each source before a second of any, then the rest
export const pickPlan = (
  candidates: SeoPlanItem[],
  done: PlanDoneRow[],
  now: Date
): Pick<SeoPlan, 'next' | 'more'> => {
  const open = openOf(candidates, done, now);
  const best = uniqBy(open, 'source');
  const next = orderBy(
    [...best, ...open.filter((p) => !best.includes(p))].slice(0, NEXT),
    scoreFor,
    'desc'
  );
  return {
    next,
    more: open.filter((p) => !next.includes(p)).slice(0, MORE),
  };
};

// a number and when it was measured. `before` is there when the earlier number
// has to be worked out again to be compared with it
type Reading = { value: number | null; date: Date; before?: number };

// the number an action is about, as it was last measured, or why it cannot be
// any more. `from` is when the number it will be set against was measured
export const measured = (
  p: SeoPlanAction,
  { ai, ranks, website, wholeAudits }: PlanEvidence,
  from?: Date
): Reading | SeoPlanUnmeasured | null => {
  switch (p.kind) {
    case 'compare':
    case 'answer':
    case 'start_ai': {
      const score = ai.run && scoreOf(ai.run.answers);
      return score ? { value: score.percent, date: ai.run!.date } : null;
    }
    case 'rank_fell':
    case 'rank_low':
    case 'easier': {
      const row =
        ranks.domain === p.domain &&
        ranks.market === p.market &&
        ranks.rows.find(
          (row) => row.keyword.toLowerCase() === p.keyword.toLowerCase()
        );
      if (!row) {
        return ranks.tracking ? 'untracked' : 'unchecked';
      }
      // the last check that could tell, one that could not says nothing
      const point = findLast(row.history, told);
      return point
        ? { value: point.position, date: new Date(point.date) }
        : null;
    }
    case 'page_two': {
      if (website?.domain !== p.domain || website.market !== p.market) {
        return 'untracked';
      }
      if (!website.listedAt) {
        return null;
      }
      const found = website.searches.find((row) => row.keyword === p.keyword);
      if (found) {
        return { value: found.position, date: website.listedAt };
      }
      // a list no newer than the number it is set against misses nothing
      return from && website.listedAt > from ? 'unlisted' : null;
    }
    case 'fix_site': {
      const check =
        !!p.pages &&
        wholeAudits.find((row) => bare(row.domain) === bare(p.domain));
      if (!check) {
        return null;
      }
      const issue = check.issues.find((row) => row.kind === p.issue);
      return { value: issue?.pages.length ?? 0, date: check.date };
    }
    default:
      return null;
  }
};

// one question put to one assistant
const askedOf = ({ engine, question }: { engine: string; question: string }) =>
  `${engine}:${question}`;

// what the AI score of an action is made of, null for one with no AI score
export const basisOf = (p: SeoPlanAction, { ai: { run } }: PlanEvidence) =>
  metricOf(p) === 'ai_score' && run && scoreOf(run.answers)
    ? JSON.stringify({
        brand: run.brand,
        answers: run.answers
          .filter((a) => a.status === 'answered')
          .map(({ engine, question, status, brands }) => ({
            engine,
            question,
            status,
            brands: brands.filter((b) => b.own),
          })),
      } satisfies PlanBasis)
    : null;

// An AI score against the one it had, over the questions and assistants both
// checks got an answer from. Another brand or other questions compare with
// nothing
const rescored = (
  basis: PlanBasis,
  run: PlanEvidence['ai']['run'],
  from: Date
) => {
  if (!run || run.date <= from) {
    return null;
  }
  const asked = run.answers.map(askedOf);
  const again = basis.answers.filter((p) => asked.includes(askedOf(p)));
  if (brandKey(run.brand) !== brandKey(basis.brand) || !again.length) {
    return 'changed' as const;
  }
  const answered = run.answers.filter((p) => p.status === 'answered');
  const shared = intersection(again.map(askedOf), answered.map(askedOf));
  const score = (answers: PlanBasis['answers']) =>
    scoreOf(answers.filter((p) => shared.includes(askedOf(p))))?.percent;
  return shared.length
    ? { before: score(again)!, value: score(answered)!, date: run.date }
    : null;
};

// What was marked done, with its number then and one measured since. An AI
// score is set against a check of its own brand, which `own` may hold and the
// workspace's weekly check not
export const planResults = (
  done: PlanDoneRow[],
  evidence: PlanEvidence,
  now: Date,
  own: PlanEvidence = evidence
): SeoPlanResult[] => {
  const since = dayjs(now).subtract(PLAN_SHOWN_WEEKS, 'week').toDate();
  const hidden = dayjs(now).subtract(PLAN_HIDDEN_WEEKS, 'week').toDate();
  // all that still keeps advice out of the plan can be undone here
  const shown = done
    .filter((p) => p.doneAt >= since)
    .filter((p, index) => index < RESULTS_SHOWN || p.doneAt >= hidden);

  const runOf = ({ brand }: PlanBasis) =>
    orderBy(
      [own.ai.run, evidence.ai.run].filter(
        (p) => p && brandKey(p.brand) === brandKey(brand)
      ),
      'date',
      'desc'
    )[0] ?? evidence.ai.run;

  return shown.map(
    ({ id, key, action, metric, value, valueAt, basis, doneAt }) => {
      const advice = JSON.parse(action) as SeoPlanAction;
      const from = valueAt ?? doneAt;
      const latest: Reading | SeoPlanUnmeasured | null = !metric
        ? null
        : basis
        ? rescored(JSON.parse(basis), runOf(JSON.parse(basis)), from)
        : measured(advice, evidence, from);
      const unmeasured = typeof latest === 'string' ? latest : null;
      const now =
        latest && typeof latest !== 'string' && latest.date > from
          ? latest
          : null;
      return {
        id,
        item: { ...advice, key, source: SOURCES[advice.kind] },
        metric: metric as SeoPlanMetric | null,
        doneAt: doneAt.toISOString(),
        // an AI score is said over the questions it is compared on
        before: valueAt
          ? { value: now?.before ?? value, date: valueAt.toISOString() }
          : null,
        now: now ? { value: now.value, date: now.date.toISOString() } : null,
        unmeasured,
      };
    }
  );
};

export const planDetail = ({
  ai,
  ranks,
  website,
  audit,
}: PlanEvidence): SeoPlanDetail => {
  const answered = ai.run?.answers.filter((p) => p.status === 'answered') ?? [];
  const checked = ranks.rows.filter((p) => p.current);
  return {
    ai: answered.length
      ? {
          askedAt: ai.run!.date.toISOString(),
          questions: uniq(answered.map((p) => p.question)).map((question) => {
            const asked = answered.filter((p) => p.question === question);
            return {
              question,
              named: tally(asked).named,
              answered: asked.length,
              rivals: addUp(ai.run!.brand, asked)
                .brands.filter((p) => p.kind !== 'own')
                .slice(0, 3)
                .map((p) => p.name),
            };
          }),
        }
      : null,
    ranks: checked.length
      ? {
          domain: ranks.domain!,
          checkedAt: ranks.checkedAt!.toISOString(),
          keywords: checked.map(({ keyword, current }) => ({
            keyword,
            // results that could not be read are no verdict
            status: current!.unread ? 'failed' : current!.status,
            position: current!.position,
          })),
        }
      : null,
    searches: website?.listedAt
      ? {
          listedAt: website.listedAt.toISOString(),
          rows: orderBy(
            stillListed(website).filter((p) => p.position > PAGE_ONE),
            ['position', 'volume'],
            ['asc', 'desc']
          ),
        }
      : null,
    audit: audit
      ? {
          domain: audit.domain,
          checkedAt: audit.date.toISOString(),
          issues: problemsOf(audit),
        }
      : null,
  };
};

// what the three answers are read from, all of one website
export type VerdictEvidence = {
  domain: string | null;
  started: boolean;
  // the AI check running
  asking: string | null;
  // a load of the website's numbers, and a website check, are running
  loading: boolean;
  auditing: boolean;
  run: PlanEvidence['ai']['run'];
  // the rank check of the website, weekly or by hand
  ranks: PlanEvidence['ranks'] | null;
  website: {
    market: SeoMarket;
    numbers: Counts | null;
    listedAt: Date | null;
    searches: SeoWebsiteSearch[];
  } | null;
  audit: CheckedSite | null;
  // the newest cut short check since a whole one
  cut: CheckedSite | null;
  // the newest try of each that did not work
  failed: Partial<Record<SeoPlanSource, Miss>>;
};

export type CheckedSite = SiteCheck & {
  score: number | null;
  pages: SeoAuditReport['pages'];
  // it read all it set out to
  whole: boolean;
  // and stopped at the most pages one check reads
  limited?: boolean;
};

type Miss = { date: Date; reason: string | null };

// a try as it is said
const said = ({ date, reason }: Miss) => ({
  date: date.toISOString(),
  reason,
});

// the try that failed after `date`, what was last measured
const failedSince = (miss: Miss | undefined, date: Date | undefined) =>
  miss && (!date || miss.date > date) ? miss : null;

const missed = (miss: Miss | null) =>
  miss ? { missed: { kind: 'failed' as const, ...said(miss) } } : {};

const aiVerdict = (
  { asking, run, failed }: VerdictEvidence,
  since: Date
): SeoAiVerdict => {
  if (asking) {
    return { kind: 'checking', checkId: asking };
  }
  const after = failedSince(failed.ai, run?.date);
  if (!run || run.date < since) {
    if (after) {
      return { kind: 'failed', ...said(after) };
    }
    return run
      ? { kind: 'stale', date: run.date.toISOString() }
      : { kind: 'unchecked' };
  }
  const heard = run.answers.filter((p) => p.status === 'answered');
  if (!heard.length) {
    return after
      ? { kind: 'failed', ...said(after) }
      : { kind: 'unanswered', date: run.date.toISOString() };
  }
  const { answered, named } = tally(heard);
  const rival = addUp(run.brand, heard).brands.find(
    (p) => p.kind !== 'own' && p.count
  );
  return {
    kind: !named ? 'not_yet' : named * 2 < answered ? 'sometimes' : 'yes',
    brand: run.brand,
    named,
    answered,
    questions: uniq(heard.map((p) => p.question)).length,
    rival: rival ? { name: rival.name, count: rival.count } : null,
    date: run.date.toISOString(),
    ...missed(after),
  };
};

const pageOf = (position: number) => Math.ceil(position / PAGE_ONE);

// the page of Google is read from the counts and the list, never guessed
const pageVerdict = (
  website: NonNullable<VerdictEvidence['website']>,
  numbers: NonNullable<NonNullable<VerdictEvidence['website']>['numbers']>,
  since: Date
): SeoGoogleVerdict => {
  const { keywords, top3, from4To10, from11To20, from21To100 } = numbers;
  const facts = {
    market: website.market,
    searches: keywords,
    date: numbers.measuredAt.toISOString(),
  };
  if (!keywords) {
    return { kind: 'not_yet', ...facts };
  }

  const { listedAt } = website;
  const listed =
    listedAt && listedAt >= since
      ? orderBy(stillListed(website), ['position', 'volume'], ['asc', 'desc'])
      : [];
  // said with the list, an answer is only as new as the older of the two
  const withList = () => ({
    ...facts,
    date: (listedAt! < numbers.measuredAt
      ? listedAt!
      : numbers.measuredAt
    ).toISOString(),
  });

  const counted = (top3 ?? 0) + (from4To10 ?? 0);
  if (counted) {
    return { kind: 'page_one', ...facts, top10: counted };
  }
  const best = listed[0];
  if (best && best.position <= PAGE_ONE) {
    const top10 = listed.filter((p) => p.position <= PAGE_ONE).length;
    return { kind: 'page_one', ...withList(), top10 };
  }
  const page = from11To20 ? 2 : best ? pageOf(best.position) : null;
  if (page) {
    const closest = best && pageOf(best.position) === page ? best : null;
    return {
      kind: 'page',
      ...(closest ? withList() : facts),
      page,
      closest,
    };
  }
  return { kind: from21To100 ? 'beyond' : 'shown', ...facts };
};

// where the searches of a rank check show the website, null when none says
const trackedVerdict = (
  ranks: VerdictEvidence['ranks'],
  since: Date
): Extract<SeoGoogleVerdict, { kind: 'tracked' }> | null => {
  if (!ranks?.checkedAt || ranks.checkedAt < since) {
    return null;
  }
  const rows = ranks.rows.flatMap(({ keyword, current }) =>
    current && current.status !== 'failed' && told(current)
      ? [{ keyword, position: current.position }]
      : []
  );
  if (!rows.length) {
    return null;
  }
  const ranked = orderBy(
    rows.flatMap(({ keyword, position }) =>
      position ? [{ keyword, position }] : []
    ),
    'position'
  );
  return {
    kind: 'tracked',
    weekly: ranks.tracking,
    market: ranks.market!,
    checked: rows.length,
    top10: ranked.filter((p) => p.position <= PAGE_ONE).length,
    best: ranked[0] ?? null,
    date: ranks.checkedAt.toISOString(),
  };
};

const googleVerdict = (
  { website, ranks, loading, failed }: VerdictEvidence,
  since: Date
): SeoGoogleVerdict => {
  const numbers = website?.numbers;
  const tracked = trackedVerdict(ranks, since);
  const fresh = !!numbers && numbers.measuredAt >= since;
  // numbers that found no search say less than a search seen to show it
  if (fresh && (numbers!.keywords || !tracked?.best)) {
    const after = failedSince(failed.google, numbers!.measuredAt);
    return {
      ...pageVerdict(website!, numbers!, since),
      ...missed(after),
    };
  }
  if (tracked) {
    return {
      ...tracked,
      ...missed(failedSince(failed.google, ranks!.checkedAt!)),
    };
  }
  const after = failedSince(failed.google, numbers?.measuredAt);
  if (loading) {
    return { kind: 'checking' };
  }
  if (after) {
    return { kind: 'failed', ...said(after) };
  }
  return website && numbers
    ? {
        kind: 'stale',
        date: numbers.measuredAt.toISOString(),
        market: website.market,
      }
    : { kind: 'unchecked' };
};

const siteVerdict = (
  { audit, cut, auditing, failed }: VerdictEvidence,
  since: Date
): SeoSiteVerdict => {
  if (auditing) {
    return { kind: 'checking' };
  }
  const last = cut ?? audit;
  const after = failedSince(failed.site, last?.date);
  // the newest check that read all it set out to still answers, else the newest
  // cut short
  const read = [audit, cut].find((p) => p && p.date >= since);
  if (!read) {
    if (after) {
      return { kind: 'failed', ...said(after) };
    }
    return last
      ? { kind: 'stale', date: last.date.toISOString() }
      : { kind: 'unchecked' };
  }
  const { score, pages, whole, issues } = read;
  const refused = refusedOf(issues);
  const date = read.date.toISOString();
  const newer = after
    ? missed(after)
    : cut && cut !== read
    ? {
        missed: {
          kind: 'partial' as const,
          date: cut.date.toISOString(),
          reason: null,
        },
      }
    : {};
  if (!whole) {
    return { kind: 'partial', pages: pages.total, date, ...newer };
  }
  return {
    kind: isHidden(issues, pages.total)
      ? 'hidden'
      : score! >= SCORE_BANDS.good
      ? 'yes'
      : score! >= SCORE_BANDS.fair
      ? 'mostly'
      : score! >= SCORE_BANDS.weak
      ? 'weak'
      : 'no',
    score: score!,
    pages: {
      ...pages,
      total: pages.total - refused,
      warning: pages.warning - refused,
    },
    limited: !!read.limited,
    wholeSite: issues.some(
      (p) => !NOT_A_FIX.includes(p.kind) && !p.pages.length
    ),
    date,
    ...newer,
  };
};

// Does AI recommend the website, does Google show it, and is it healthy. Each
// is read from no older data than the advice is
export const planVerdicts = (
  evidence: VerdictEvidence,
  now: Date
): SeoVerdicts => {
  const since = freshSince(now);
  return {
    domain: evidence.domain,
    started: evidence.started,
    ai: aiVerdict(evidence, since),
    google: googleVerdict(evidence, since),
    site: siteVerdict(evidence, since),
  };
};
