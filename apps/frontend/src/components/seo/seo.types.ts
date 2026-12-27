import type {
  SeoEngine,
  SeoInsights,
  SeoKeyword,
  SeoLookupKind,
  SeoMarket,
  SeoRank,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

export type SeoCheckStatus = 'running' | 'done' | 'failed';

export type SeoOverview = {
  // left holds the extra credits bought; canBuy is set while packs are sold
  credits: {
    left: number;
    limit: number;
    monthly: boolean;
    extra?: number;
    canBuy?: boolean;
  };
  cost: { answer: number };
  engines: { id: SeoEngine; label: string }[];
  checks: {
    id: string;
    brand: string;
    domain: string;
    status: SeoCheckStatus;
    createdAt: string;
    named: number;
    answered: number;
  }[];
  tracker: SeoTracker | null;
};

// the one check that is repeated every week, its latest scores oldest first
export type SeoTracker = {
  id: string;
  brand: string;
  domain: string;
  questions: string[];
  engines: SeoEngine[];
  nextRunAt: string;
  pausedReason: string | null;
  weeklyCredits: number;
  // the weekly result by email, to everyone in the workspace
  emailEnabled: boolean;
  history: {
    checkId: string;
    // failed: nothing could be asked that week, and nothing was charged
    status: Exclude<SeoCheckStatus, 'running'>;
    createdAt: string;
    score: SeoInsights['score'];
  }[];
};

export type SeoAnswer = {
  id: string;
  question: string;
  engine: SeoEngine;
  status: 'pending' | 'answered' | 'no_answer' | 'failed';
  answer: string | null;
  citations: { url: string; domain: string; title: string | null }[];
  brands: { own: boolean; mentioned: boolean; cited: boolean }[];
};

type SeoTally = { answered: number; named: number; cited: number };

export type SeoCheck = {
  id: string;
  brand: string;
  domain: string;
  status: SeoCheckStatus;
  error: string | null;
  createdAt: string;
  answers: SeoAnswer[];
  summary: {
    overall: SeoTally;
    engines: (SeoTally & { engine: SeoEngine })[];
  };
  insights: SeoInsights;
};

export type SeoCredits = SeoOverview['credits'];

export type SeoKeywordInput = { keyword: string; market: SeoMarket };
export type SeoRankInput = {
  domain: string;
  keywords: string[];
  market: SeoMarket;
};

type SeoLookupOf<Kind, Input, Row> = {
  id: string;
  kind: Kind;
  status: SeoCheckStatus;
  createdAt: string;
  credits: number;
  error: string | null;
  input: Input;
  result: Row[] | null;
};

export type SeoKeywordLookup = SeoLookupOf<
  'keywords',
  SeoKeywordInput,
  SeoKeyword
>;
export type SeoRankLookup = SeoLookupOf<'ranks', SeoRankInput, SeoRank>;
export type SeoLookup = SeoKeywordLookup | SeoRankLookup;

export type SeoLookups = {
  credits: SeoCredits;
  prices: Record<SeoLookupKind, number>;
  markets: { id: SeoMarket; label: string }[];
  lookups: {
    id: string;
    status: SeoCheckStatus;
    createdAt: string;
    credits: number;
    input: SeoKeywordInput | SeoRankInput;
    delivered: number;
    ranked: number;
  }[];
};
