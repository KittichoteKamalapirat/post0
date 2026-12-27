// What a check's page adds up from its answers, pure so it is tested on its own
import { groupBy, orderBy, uniq, uniqBy } from 'lodash';
import {
  brandKey,
  BrandMatch,
  onSite,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.matching';
import type {
  SeoBrandKind,
  SeoInsights,
  SeoScore,
  SeoSiteKind,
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

// places a creator can post on or answer in
const COMMUNITY_SITES = [
  'reddit.com',
  'quora.com',
  'youtube.com',
  'tiktok.com',
  'instagram.com',
  'facebook.com',
  'x.com',
  'twitter.com',
  'linkedin.com',
  'medium.com',
  'producthunt.com',
  'news.ycombinator.com',
];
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
