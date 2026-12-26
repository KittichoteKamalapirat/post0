import type { SeoEngine } from '@post0/nestjs-libraries/dtos/seo/seo.dto';

// What the /seo endpoints return, see seo.service.ts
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
};
