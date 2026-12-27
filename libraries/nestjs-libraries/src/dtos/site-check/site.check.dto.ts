import { IsString, MaxLength, MinLength } from 'class-validator';

export class SiteCheckDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  url: string;
}

export type SiteCheckStatus = 'pass' | 'warn' | 'fail';

export type SiteCheckItem = {
  id:
    | 'robots'
    | 'server'
    | 'noindex'
    | 'text'
    | 'title'
    | 'description'
    | 'heading'
    | 'structured'
    | 'sitemap'
    | 'canonical';
  label: string;
  status: SiteCheckStatus;
  points: number;
  max: number;
  // what the check saw on this site, in one sentence
  found: string;
  // how to put it right, only when points were lost
  fix?: string;
  // lines the owner can paste as they are
  code?: string;
};

export type SiteCheckAssistant = {
  id: 'chatgpt' | 'claude' | 'perplexity' | 'google' | 'copilot';
  name: string;
  // the crawler that decides whether this assistant can find the site
  bot: string;
  allowed: boolean;
};

// Worth knowing, but no assistant asks for it, so it never moves the score
export type SiteCheckExtra = {
  id: 'llms' | 'markdown' | 'training';
  label: string;
  on: boolean;
  found: string;
};

export type SiteCheckResult = {
  url: string;
  host: string;
  checkedAt: string;
  score: number;
  // the result in one sentence
  verdict: string;
  // every open point as one request to a coding assistant, null when none is
  prompt: string | null;
  assistants: SiteCheckAssistant[];
  checks: SiteCheckItem[];
  extras: SiteCheckExtra[];
  // the page as a reader that does not run JavaScript gets it
  seen: {
    title: string | null;
    description: string | null;
    heading: string | null;
    words: number;
    text: string;
  };
};
