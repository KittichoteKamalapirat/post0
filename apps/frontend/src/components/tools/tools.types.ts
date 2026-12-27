import type { TrendPeriod } from '@post0/nestjs-libraries/dtos/tools/rising.topics.dto';
import type {
  AdFormat,
  AdPart,
} from '@post0/nestjs-libraries/dtos/tools/ad.score.dto';

export interface HookVersion {
  line: string;
  score: number;
}

export interface Tries {
  left: number;
  limit: number;
}

export interface HookResult extends HookVersion, Tries {
  reason: string;
  stronger: HookVersion[];
}

export interface FormatBeat {
  part: string;
  does: string;
  line: string;
}

export interface FormatBreakdown extends Tries {
  name: string;
  why: string;
  beats: FormatBeat[];
}

export interface RisingTopics extends Tries {
  niche: string;
  period: TrendPeriod;
  rising: { query: string; growth: number; breakout: boolean }[];
  popular: string[];
}

export interface AdScore extends Tries {
  // the sum of the points of the parts
  score: number;
  format: AdFormat;
  parts: { key: AdPart; points: number; note: string }[];
  // one sentence on the whole ad
  verdict: string;
  fixes: { part: AdPart; title: string; text: string }[];
}

export interface CreatorTools {
  hookTest: Tries;
  format: Tries;
  // null when the server has no source of trends
  rising: Tries | null;
  ad: Tries;
  grade: { channels: GradeChannel[]; platforms: string[] };
}

export interface GradeChannel {
  id: string;
  name: string;
  picture: string | null;
  identifier: string;
}

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';

export type NextMark = 'repeat' | 'newHook' | 'stop';

export interface NextPost {
  id: string;
  hook: string;
  publishDate: string;
  url: string;
  views: number;
  // for every 1,000 views, null when the platform gives no shares
  shares: number | null;
  // null when the post fits none of the marks
  mark: NextMark | null;
}

export interface WhatNext {
  usual: { views: number; shares: number };
  // how many more posts it takes before any of them gets a mark
  missing: number;
  // posts the platform gave no numbers for
  unread: number;
  posts: NextPost[];
}

export interface AccountGrade {
  views: number;
  // null when the channel has too few views to grade
  grade: Grade | null;
  subjects: {
    key: 'likes' | 'comments' | 'shares';
    per100: number;
    grade: Grade;
  }[];
}
