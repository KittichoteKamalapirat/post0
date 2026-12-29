// What a check's page adds up from its answers, pure so it is tested on its own
import {
  groupBy,
  intersectionBy,
  mean,
  orderBy,
  round,
  sortBy,
  uniq,
  uniqBy,
} from 'lodash';
import {
  brandKey,
  BrandMatch,
  onSite,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.matching';
import { COMMUNITY_SITES } from '@post0/nestjs-libraries/database/prisma/seo/seo.sites';
import type {
  SeoBrandKind,
  SeoChanges,
  SeoInsights,
  SeoRank,
  SeoRankChange,
  SeoRankPoint,
  SeoRankSummary,
  SeoScore,
  SeoSiteKind,
  SeoTop10Changes,
  SeoTrackedKeyword,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

// only what is read here: the frontend's tests type check this file, and should
// not pull in the provider's client with it
type Citation = { url: string; domain: string; title: string | null };
type Answered = { status: string; brands: BrandMatch[] };
export type ReadAnswer = Answered & {
  question: string;
  citations: Citation[];
  // names, null when they could not be told
  others: string[] | null;
};

const MAX_SITES = 20;
const MAX_NAMED_INSTEAD = 3;

export const siteKind = (
  site: string,
  own: string,
  rivals: string[] = []
): SeoSiteKind => {
  if (onSite(site, own)) {
    return 'own';
  }
  if (rivals.some((p) => onSite(site, p))) {
    return 'rival';
  }
  return COMMUNITY_SITES.some((p) => onSite(site, p)) ? 'community' : 'other';
};

// named means the answer says the name. A page of theirs used as a source is
// counted apart, as cited
const isNamed = (brand?: BrandMatch) => !!brand?.mentioned;

// only answered questions count: an assistant that said nothing is no verdict
export const tally = (answers: Answered[]) => {
  const answered = answers.filter((a) => a.status === 'answered');
  const own = answered.map((a) => a.brands.find((b) => b.own));
  return {
    answered: answered.length,
    named: own.filter(isNamed).length,
    cited: own.filter((b) => b?.cited).length,
  };
};

export const summarize = (answers: (Answered & { engine: string })[]) => ({
  overall: tally(answers),
  engines: uniq(answers.map((a) => a.engine)).map((engine) => ({
    engine,
    ...tally(answers.filter((a) => a.engine === engine)),
  })),
});

// the share of answered answers that say the customer's name
export const scoreOf = (answers: Answered[]): SeoScore | null => {
  const { answered, named } = tally(answers);
  return answered
    ? {
        percent: Math.round((named / answered) * 100),
        mentioned: named,
        answered,
      }
    : null;
};

// the brands one answer names besides the customer's, each once
export const rivalsNamed = ({
  brands,
  others,
}: Pick<ReadAnswer, 'brands' | 'others'>) =>
  uniqBy(
    [
      ...brands
        .filter((p) => !p.own && p.mentioned)
        .map(({ name }) => ({ name, kind: 'listed' as SeoBrandKind })),
      ...(others || []).map((name) => ({
        name,
        kind: 'other' as SeoBrandKind,
      })),
    ],
    (p) => brandKey(p.name)
  );

// by how many answers name each, then by who was named first. The "_" keeps a
// name that is all digits from jumping that order as an object key
const rank = (answers: ReadAnswer[]) =>
  orderBy(
    Object.values(
      groupBy(answers.flatMap(rivalsNamed), (p) => `_${brandKey(p.name)}`)
    ).map((named) => ({ ...named[0], count: named.length })),
    'count',
    'desc'
  );

export const insights = (
  answers: ReadAnswer[],
  check: { brand: string; domain: string },
  competitors: { name: string; domain?: string }[]
): SeoInsights => {
  const answered = answers.filter((a) => a.status === 'answered');
  const score = scoreOf(answers);
  const rivalSites = competitors.flatMap((p) => p.domain || []);
  const cited = groupBy(
    answered.flatMap((a) => uniqBy(a.citations, 'domain')),
    'domain'
  );

  // every rival the customer listed is shown, named by an answer or not
  const unnamed = competitors.map(({ name }) => ({
    name,
    kind: 'listed' as SeoBrandKind,
    count: 0,
  }));

  return {
    score,
    brands: orderBy(
      [
        {
          name: check.brand,
          kind: 'own' as SeoBrandKind,
          count: score?.mentioned || 0,
        },
        ...uniqBy([...rank(answered), ...unnamed], (p) => brandKey(p.name)),
      ],
      'count',
      'desc'
    ),
    sources: orderBy(
      Object.entries(cited),
      [([, pages]) => pages.length, ([domain]) => domain],
      ['desc', 'asc']
    )
      .slice(0, MAX_SITES)
      .map(([domain, pages]) => {
        const { url, title } = pages.find((p) => p.title) || pages[0];
        return {
          domain,
          kind: siteKind(domain, check.domain, rivalSites),
          count: pages.length,
          url,
          title,
        };
      }),
    gaps: uniq(answered.map((a) => a.question)).flatMap((question) => {
      const asked = answered.filter((a) => a.question === question);
      if (tally(asked).named) {
        return [];
      }
      const names = rank(asked)
        .slice(0, MAX_NAMED_INSTEAD)
        .map((p) => p.name);
      // no name is not "named nobody" while an answer could not be read for them
      const unknown = !names.length && asked.some((a) => !a.others);
      return [{ question, brands: unknown ? null : names }];
    }),
  };
};

type RankRun = { date: Date; ranks: SeoRank[] };

// out of the top 30 is below every place in it
const place = ({ position }: SeoRankPoint) =>
  position ?? Number.MAX_SAFE_INTEGER;

const moveOf = (
  current: SeoRankPoint | null,
  previous: SeoRankPoint | null
): SeoRankChange | null => {
  if (!current || current.status === 'failed') {
    return null;
  }
  if (!previous) {
    return 'new';
  }
  if (current.unread || previous.unread) {
    return 'unknown';
  }
  const moved = place(previous) - place(current);
  return moved > 0 ? 'up' : moved < 0 ? 'down' : 'same';
};

const pointOf = (date: Date, rank: SeoRank): SeoRankPoint => ({
  date: date.toISOString(),
  status: rank.status,
  position: rank.status === 'ranked' ? rank.position : null,
  url: rank.status === 'ranked' ? rank.url : null,
  ...(rank.status === 'not_ranked' && rank.unread
    ? { unread: rank.unread }
    : {}),
});

// each tracked keyword over the runs of a tracker, which come oldest first
export const rankRows = (
  keywords: string[],
  runs: RankRun[]
): SeoTrackedKeyword[] =>
  keywords.map((keyword) => {
    const points = runs.map(({ date, ranks }) => {
      const rank = ranks.find(
        (p) => p.keyword.toLowerCase() === keyword.toLowerCase()
      );
      return rank ? pointOf(date, rank) : null;
    });
    const current = points[points.length - 1] ?? null;
    const history = points.filter(
      (p): p is SeoRankPoint => !!p && p.status !== 'failed'
    );
    const previous =
      history.filter((p) => p !== current).slice(-1)[0] ?? null;

    return {
      keyword,
      current,
      previous,
      change: moveOf(current, previous),
      history,
    };
  });

// the latest number of a series, against the one before it and the first one
export const changes = (
  series: { date: string; value: number }[]
): SeoChanges => {
  const last = series[series.length - 1];
  const since = (point?: { date: string; value: number }) =>
    point && series.length > 1
      ? { by: last.value - point.value, since: point.date }
      : null;
  return {
    previous: since(series[series.length - 2]),
    first: since(series[0]),
  };
};

// a website is the same one with "www." and without
export const bare = (domain: string) => domain.replace(/^www\./, '');

// a keyword not found among results that could not all be read may be there
export const told = ({ status, unread }: SeoRankPoint) =>
  status === 'ranked' || !unread;

const inTop10 = ({ position }: SeoRankPoint) =>
  position !== null && position <= 10;

// what each weekly run found for each keyword it could tell about, oldest first
const rankRuns = (rows: SeoTrackedKeyword[]) => {
  const points = rows.flatMap(({ keyword, history }) =>
    history.filter(told).map((point) => ({ keyword, ...point }))
  );
  return sortBy(Object.entries(groupBy(points, 'date')), ([date]) => date);
};

export const rankTrend = (rows: SeoTrackedKeyword[]): SeoRankSummary[] =>
  rankRuns(rows).map(([date, points]) => {
    const places = points.flatMap(({ position }) =>
      position === null ? [] : [position]
    );
    return {
      date,
      top10: points.filter(inTop10).length,
      checked: points.length,
      found: places.length,
      averagePosition: places.length ? round(mean(places), 1) : null,
    };
  });

// how many keywords are in the top 10 against an earlier run, counting only
// those both runs could tell about, so that a new keyword is no gain. `partial`
// when that leaves a keyword of either run out, as the two totals then differ
export const top10Changes = (
  rows: SeoTrackedKeyword[]
): SeoTop10Changes => {
  const runs = rankRuns(rows);
  const [, latest] = runs[runs.length - 1] ?? [];
  const since = (run?: (typeof runs)[number]) => {
    if (!run || runs.length < 2) {
      return null;
    }
    const [date, before] = run;
    const both = intersectionBy(before, latest, 'keyword').map(
      (p) => p.keyword
    );
    const counted = (points: typeof before) =>
      points.filter((p) => both.includes(p.keyword) && inTop10(p)).length;
    return both.length
      ? {
          by: counted(latest) - counted(before),
          since: date,
          ...(both.length < Math.max(before.length, latest.length)
            ? { partial: true }
            : {}),
        }
      : null;
  };
  return { previous: since(runs[runs.length - 2]), first: since(runs[0]) };
};
