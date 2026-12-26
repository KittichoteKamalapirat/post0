import type {
  SeoEngine,
  SeoInsights,
  SeoKeyword,
  SeoLookupKind,
  SeoMarket,
  SeoRank,
  SeoScore,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

export type SeoCheckStatus = 'running' | 'done' | 'failed';

export type SeoOverview = {
  credits: { left: number; limit: number; monthly: boolean };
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
    score: SeoScore | null;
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
    rivals: { name: string; named: number }[];
    domains: { domain: string; count: number }[];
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
