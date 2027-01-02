import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsFQDN,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Max,
  Min,
  MinLength,
  ValidateBy,
  ValidateNested,
} from 'class-validator';
import { creditPacks } from '@post0/nestjs-libraries/database/prisma/subscriptions/pricing';

export const SEO_ENGINES = {
  chatgpt: 'ChatGPT',
  gemini: 'Gemini',
  google_ai_overview: 'Google AI Overviews',
} as const;
export type SeoEngine = keyof typeof SEO_ENGINES;

// DataForSEO codes. Its keyword database and its Google results both take each
// pair, see the location lists in its docs before adding one
export const SEO_MARKETS = {
  us: {
    label: 'United States (English)',
    locationCode: 2840,
    languageCode: 'en',
  },
  gb: {
    label: 'United Kingdom (English)',
    locationCode: 2826,
    languageCode: 'en',
  },
  ca: { label: 'Canada (English)', locationCode: 2124, languageCode: 'en' },
  au: { label: 'Australia (English)', locationCode: 2036, languageCode: 'en' },
  in: { label: 'India (English)', locationCode: 2356, languageCode: 'en' },
  de: { label: 'Germany (German)', locationCode: 2276, languageCode: 'de' },
  fr: { label: 'France (French)', locationCode: 2250, languageCode: 'fr' },
  es: { label: 'Spain (Spanish)', locationCode: 2724, languageCode: 'es' },
  br: { label: 'Brazil (Portuguese)', locationCode: 2076, languageCode: 'pt' },
  jp: { label: 'Japan (Japanese)', locationCode: 2392, languageCode: 'ja' },
  th: { label: 'Thailand (Thai)', locationCode: 2764, languageCode: 'th' },
  id: {
    label: 'Indonesia (Indonesian)',
    locationCode: 2360,
    languageCode: 'id',
  },
} as const;
export type SeoMarket = keyof typeof SEO_MARKETS;

export const SEO_LOOKUP_KINDS = ['keywords', 'ranks'] as const;
export type SeoLookupKind = (typeof SEO_LOOKUP_KINDS)[number];
// everything a lookup row can pay for: a website's numbers load has no list
// or page of its own
export type SeoChargeKind = SeoLookupKind | 'website';

export const SEO_INTENTS = [
  'informational',
  'navigational',
  'commercial',
  'transactional',
] as const;

export type SeoKeyword = {
  keyword: string;
  // searches a month
  volume: number;
  // 0 to 100
  difficulty: number | null;
  intent: (typeof SEO_INTENTS)[number] | null;
  // US dollars
  cpc: number | null;
};

export type SeoSite = { domain: string | null; title: string | null };

export type SeoRank = { keyword: string } & (
  | {
      status: 'ranked';
      position: number;
      url: string | null;
      title: string | null;
      top: SeoSite[];
    }
  // unread counts results whose site could not be read, any could be theirs
  | { status: 'not_ranked'; top: SeoSite[]; unread?: number }
  | { status: 'failed' }
);

// what one run of the weekly rank tracking found for one keyword
export type SeoRankPoint = {
  date: string;
  status: SeoRank['status'];
  // null unless ranked
  position: number | null;
  url: string | null;
  unread?: number;
};

// unknown: a result that could not be read might be theirs, so no claim is made
export type SeoRankChange = 'new' | 'up' | 'down' | 'same' | 'unknown';

export type SeoTrackedKeyword = {
  keyword: string;
  // what the latest run found, null for a keyword added since
  current: SeoRankPoint | null;
  // what the last run before it that could check it found
  previous: SeoRankPoint | null;
  // null: nothing was found out in the latest run
  change: SeoRankChange | null;
  // the runs that could check it, oldest first
  history: SeoRankPoint[];
};

// the weekly Google rank tracking of a workspace
export type SeoRankTracking = {
  id: string;
  domain: string;
  market: SeoMarket;
  keywords: string[];
  nextRunAt: string;
  pausedReason: string | null;
  emailEnabled: boolean;
  weeklyCredits: number;
  // the last run that ended. failed: nothing could be checked, nothing charged
  latest: { lookupId: string; status: string; date: string } | null;
  // one for each keyword, in the customer's order
  rows: SeoTrackedKeyword[];
};

// What Google shows of a website, as DataForSEO estimates it
export type SeoWebsiteNumbers = {
  // searches the website shows up for, and how far down
  keywords: number;
  // null when the provider did not tell
  top3: number | null;
  from4To10: number | null;
  from11To20: number | null;
  from21To100: number | null;
  // estimated visits from Google a month, not the website's real traffic
  visits: number;
};

export type SeoWebsitePoint = SeoWebsiteNumbers & { month: string };

// one search Google shows a website for, and where
export type SeoWebsiteSearch = {
  keyword: string;
  position: number;
  // searches a month
  volume: number;
};

// how a number moved since an earlier point of its series
export type SeoChange = { by: number; since: string };
export type SeoChanges = {
  previous: SeoChange | null;
  first: SeoChange | null;
};

// partial: keywords that only one of the two runs could tell are left out of it
type SeoTop10Change = SeoChange & { partial?: boolean };
export type SeoTop10Changes = {
  previous: SeoTop10Change | null;
  first: SeoTop10Change | null;
};

export type SeoWebsiteBlock = {
  // the website followed, null before its first load
  site: { domain: string; market: SeoMarket } | null;
  // one for each month, oldest first
  points: SeoWebsitePoint[];
  change: { keywords: SeoChanges; visits: SeoChanges };
  updatedAt: string | null;
  weekly: {
    on: boolean;
    // there is a weekly AI check or rank tracking for it to run with
    available: boolean;
    nextRunAt: string | null;
    // why the last weekly update brought no numbers, and when
    skipped: string | null;
    skippedAt: string | null;
  };
  // credits for each button of the website shown. `history` is null when the
  // past 12 months are already here
  prices: { load: number; history: number | null };
  // false when the provider is not set up
  enabled: boolean;
};

// a weekly check that is not coming for lack of credits, with what a week of it
// takes
export type SeoPaused = { weeklyCredits: number } | null;

export type SeoScorePoint = { date: string; score: number };

// what one weekly rank check found, over the keywords it could tell about
export type SeoRankSummary = {
  date: string;
  top10: number;
  checked: number;
  // of those, the ones found, which the average position is over
  found: number;
  // null when the site was found for none of them
  averagePosition: number | null;
};

// everything the SEO overview shows, all from what is stored
// what a press that loads a website answers. `unread` is there when the list of
// searches could not be read: what was charged, and what the load costs
export type SeoWebsiteLoaded = {
  id: string;
  unread?: { credits: number; price: number };
};

export type SeoTrends = {
  credits: {
    left: number;
    limit: number;
    monthly: boolean;
    extra?: number;
    canBuy?: boolean;
  };
  ai: {
    brand: string | null;
    points: SeoScorePoint[];
    change: SeoChanges;
    paused: SeoPaused;
  };
  ranks: {
    domain: string | null;
    points: SeoRankSummary[];
    change: SeoTop10Changes;
    paused: SeoPaused;
  };
  website: SeoWebsiteBlock & {
    // what the first load starts with, from what the workspace already uses
    suggested: { domain: string; market: SeoMarket } | null;
  };
  audit: {
    domain: string | null;
    points: SeoScorePoint[];
    change: SeoChanges;
  };
};

// The plan at the top of the Overview, made from what the workspace has stored
export type SeoPlanSource = 'ai' | 'google' | 'site';

export type SeoPlanAction =
  // a rival AI names far more often than the customer
  | {
      kind: 'compare';
      brand: string;
      rival: string;
      rivalCount: number;
      ownCount: number;
      answered: number;
    }
  // a question whose answers do not name the customer. `instead` is null when
  // who they named could not be told
  | {
      kind: 'answer';
      brand: string;
      question: string;
      instead: string[] | null;
    }
  // a tracked keyword that moved down, `position` null past the depth checked
  | {
      kind: 'rank_fell';
      keyword: string;
      domain: string;
      market: SeoMarket;
      previous: number;
      position: number | null;
      checkedAt: string;
    }
  | {
      kind: 'rank_low';
      keyword: string;
      domain: string;
      market: SeoMarket;
      position: number;
      checkedAt: string;
    }
  // a search the website shows up for just off page 1
  | {
      kind: 'page_two';
      keyword: string;
      domain: string;
      market: SeoMarket;
      position: number;
      volume: number;
      listedAt: string;
      // no other search close to page 1 is searched as much
      mostSearched: boolean;
    }
  // a tracked keyword too big to rank for yet
  | {
      kind: 'easier';
      keyword: string;
      domain: string;
      market: SeoMarket;
      volume: number;
      checkedAt: string;
    }
  // `pages` is 0 for a problem of the website as a whole
  | {
      kind: 'fix_site';
      issue: SeoAuditKind;
      severity: SeoAuditSeverity;
      domain: string;
      pages: number;
      checkedAt: string;
    }
  // `checkId` is the check whose page can start the weekly one
  | { kind: 'start_ai'; checkId: string | null }
  | { kind: 'load_website' | 'start_ranks' | 'start_audit' }
  // the numbers of the website followed are too old to speak of it
  | { kind: 'update_website'; domain: string; measuredAt: string }
  // a load of this country counted no search at all, which another may
  | { kind: 'other_country'; domain: string; market: SeoMarket };

// `key` names what is advised and about what
export type SeoPlanItem = SeoPlanAction & {
  key: string;
  source: SeoPlanSource;
};

// the number an action is about. `value` is null for a keyword not in the top
// places checked
export type SeoPlanMetric = 'ai_score' | 'position' | 'pages';
export type SeoPlanReading = { value: number | null; date: string };
// why no newer number is coming for something marked done. unlisted: a newer
// list of searches does not have it. untracked: the weekly rank tracking or the
// followed website covers it no longer. unchecked: the latest rank check run by
// hand did not cover it. changed: the AI check is now for another brand or
// other questions
export type SeoPlanUnmeasured =
  | 'unlisted'
  | 'untracked'
  | 'unchecked'
  | 'changed';

export type SeoPlanResult = {
  id: string;
  item: SeoPlanItem;
  metric: SeoPlanMetric | null;
  doneAt: string;
  // the number when it was marked done, and the one measured since, if any
  before: SeoPlanReading | null;
  now: SeoPlanReading | null;
  unmeasured: SeoPlanUnmeasured | null;
};

// what stands behind the plan, a part null where there is nothing stored
export type SeoPlanDetail = {
  ai: {
    askedAt: string;
    questions: {
      question: string;
      named: number;
      answered: number;
      rivals: string[];
    }[];
  } | null;
  ranks: {
    domain: string;
    checkedAt: string;
    keywords: {
      keyword: string;
      status: SeoRank['status'];
      position: number | null;
    }[];
  } | null;
  searches: { listedAt: string; rows: SeoWebsiteSearch[] } | null;
  audit: {
    domain: string;
    checkedAt: string;
    issues: {
      issue: SeoAuditKind;
      severity: SeoAuditSeverity;
      pages: number;
    }[];
  } | null;
};

// The three questions at the top of the Overview, answered from what is stored
// about one website. `date` is when what stands behind an answer was measured
// a try newer than the answer that did not work, or a website check that was
// cut short. `reason` is what the try said, when it said anything
export type SeoMissedTry = {
  kind: 'failed' | 'partial';
  date: string;
  reason: string | null;
};

// why a question has no answer
export type SeoNoAnswer =
  // nothing was tried
  | { kind: 'unchecked' }
  // what there is was measured too long ago to answer from
  | { kind: 'stale'; date: string }
  // the last try did not work
  | { kind: 'failed'; date: string; reason: string | null };

export type SeoAiVerdict =
  | SeoNoAnswer
  | { kind: 'checking'; checkId: string }
  // asked, and no assistant gave an answer
  | { kind: 'unanswered'; date: string }
  | {
      kind: 'not_yet' | 'sometimes' | 'yes';
      brand: string;
      // answers that named the brand, out of `answered`
      named: number;
      answered: number;
      questions: number;
      // the other brand named most, null when no other was named
      rival: { name: string; count: number } | null;
      date: string;
      missed?: SeoMissedTry;
    };

type SeoGoogleFacts = {
  market: SeoMarket;
  searches: number;
  date: string;
  missed?: SeoMissedTry;
};

export type SeoGoogleVerdict =
  | Exclude<SeoNoAnswer, { kind: 'stale' }>
  | { kind: 'stale'; date: string; market: SeoMarket }
  | { kind: 'checking' }
  // no numbers of the website are stored, so the answer is from the searches
  // tracked every week, or checked by hand
  | {
      kind: 'tracked';
      weekly: boolean;
      market: SeoMarket;
      // the searches the check could tell about, and those on page 1
      checked: number;
      top10: number;
      best: { keyword: string; position: number } | null;
      date: string;
      missed?: SeoMissedTry;
    }
  // not_yet: shown for nothing. beyond: nothing on pages 1 and 2. shown: how
  // far down is not known
  | ({ kind: 'not_yet' | 'beyond' | 'shown' } & SeoGoogleFacts)
  | ({ kind: 'page_one'; top10: number } & SeoGoogleFacts)
  | ({
      kind: 'page';
      page: number;
      // the search nearest page 1, null when the list does not have it
      closest: SeoWebsiteSearch | null;
    } & SeoGoogleFacts);

export type SeoSiteVerdict =
  | SeoNoAnswer
  | { kind: 'checking' }
  // the check was cut short, so it cannot say the website is fine
  | { kind: 'partial'; pages: number; date: string; missed?: SeoMissedTry }
  // `hidden`: every page read asks search engines to leave it out
  | {
      kind: 'yes' | 'mostly' | 'weak' | 'no' | 'hidden';
      score: number;
      // without the pages the check was only refused
      pages: SeoAuditReport['pages'];
      // the check stopped at the most pages one reads
      limited: boolean;
      // something is to fix on the website as a whole, not on a page
      wholeSite: boolean;
      date: string;
      missed?: SeoMissedTry;
    };

export type SeoVerdicts = {
  // null before a website was checked
  domain: string | null;
  // anything was checked, or is being checked
  started: boolean;
  ai: SeoAiVerdict;
  google: SeoGoogleVerdict;
  site: SeoSiteVerdict;
};

export type SeoPlan = {
  // the step under each answer, about the website the answers are about
  steps: Partial<Record<SeoPlanSource, SeoPlanItem>>;
  // up to 3, the biggest effect first
  next: SeoPlanItem[];
  more: SeoPlanItem[];
  done: SeoPlanResult[];
  detail: SeoPlanDetail;
  verdicts: SeoVerdicts;
};

export class MarkSeoPlanDoneDto {
  @IsString()
  @MinLength(1)
  @MaxLength(600)
  key: string;
}

// what a check's answers add up to, computed when it is read
export type SeoScore = { percent: number; mentioned: number; answered: number };
export type SeoBrandKind = 'own' | 'listed' | 'other';
export type SeoSiteKind = 'own' | 'rival' | 'community' | 'other';
export type SeoInsights = {
  score: SeoScore | null;
  brands: { name: string; kind: SeoBrandKind; count: number }[];
  sources: {
    domain: string;
    kind: SeoSiteKind;
    count: number;
    url: string;
    title: string | null;
  }[];
  // brands is null when who was named instead is not known
  gaps: { question: string; brands: string[] | null }[];
};

// what to do next after a check. A video, post or page answers `question`, a
// listing is asking `domain` to add them, community is answering `question` there
export const SEO_TODO_KINDS = [
  'video',
  'post',
  'page',
  'listing',
  'community',
  'site',
] as const;
export type SeoTodoKind = (typeof SEO_TODO_KINDS)[number];
export type SeoTodo = {
  id: string;
  kind: SeoTodoKind;
  title: string;
  why: string;
  question?: string;
  domain?: string;
};
// null: not made. making: another reader is at it, so ask again
export type SeoTodos = { todos: SeoTodo[] | null; making: boolean };

// the AI search form, filled from a website
export type SeoSetup = {
  brand: string;
  description: string;
  questions: string[];
  competitors: { name: string; domain?: string }[];
};

// the same as the model lists it, before it is checked
export type SeoSetupDraft = {
  brand: string;
  description: string;
  questions: string[];
  competitors: { name: string; domain?: string | null }[];
};

// a weekly check asks no more of a check's questions than this
export const SEO_TRACKED_QUESTIONS = 5;
export const SEO_RANK_DEPTH = 30;
export const SEO_MAX_RANK_KEYWORDS = 10;

// DataForSEO bills a keyword holding one of these operators five times over
const NO_SEARCH_OPERATOR =
  /^(?![\s\S]*(?<![a-z])(allinanchor|allintext|allintitle|allinurl|cache|define|definition|filetype|id|inanchor|info|intext|intitle|inurl|link|site):)/i;

// no control characters, the keywords column cannot keep a NUL, and no half of
// an emoji
export const isPrintable = (value: unknown) =>
  typeof value === 'string' && !/[\p{Cc}\p{Cs}]/u.test(value);

const trim = (value: unknown) =>
  typeof value === 'string' ? value.trim() : value;

// "https://www.Acme.com/pricing" names the host "www.acme.com"
const hostName = ({ value }: { value: unknown }) => {
  const text = trim(value);
  if (typeof text !== 'string') {
    return text;
  }
  if (!text) {
    return undefined;
  }
  try {
    return new URL(
      /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`
    ).hostname.replace(/\.$/, '');
  } catch {
    return text;
  }
};

// stored without "www.", the same form a cited page's host takes
export const bareDomain = (params: { value: unknown }) => {
  const host = hostName(params);
  return typeof host === 'string' ? host.replace(/^www\./, '') : host;
};

class SeoBrandDto {
  @Transform(({ value }) => trim(value))
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  brand: string;

  // IsFQDN bounds each label, not the whole name
  @Transform(bareDomain)
  @IsFQDN()
  @MaxLength(253)
  domain: string;
}

export class SeoCompetitorDto {
  @Transform(({ value }) => trim(value))
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @Transform(bareDomain)
  @IsOptional()
  @IsFQDN()
  @MaxLength(253)
  domain?: string;
}

export class StartSeoCheckDto extends SeoBrandDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => SeoCompetitorDto)
  competitors?: SeoCompetitorDto[];

  @Transform(({ value }) => (Array.isArray(value) ? value.map(trim) : value))
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ArrayUnique((question) => String(question).toLowerCase())
  @IsString({ each: true })
  @MinLength(5, { each: true })
  @MaxLength(300, { each: true })
  questions: string[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn(Object.keys(SEO_ENGINES), { each: true })
  engines: SeoEngine[];
}

export class StartSeoTrackerDto {
  @IsUUID()
  checkId: string;
}

export class UpdateSeoTrackerDto {
  @IsBoolean()
  emailEnabled: boolean;
}

export class StartSeoRankTrackerDto {
  @IsUUID()
  lookupId: string;
}

export class SuggestSeoQuestionsDto extends SeoBrandDto {
  @Transform(({ value }) => trim(value))
  @IsString()
  @MinLength(10)
  @MaxLength(600)
  description: string;
}

export class SearchSeoKeywordsDto {
  @Transform(({ value }) => trim(value))
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  keyword: string;

  @IsIn(Object.keys(SEO_MARKETS))
  market: SeoMarket;
}

// the keywords of a rank check, and of weekly rank tracking
export class SeoRankKeywordsDto {
  @Transform(({ value }) => (Array.isArray(value) ? value.map(trim) : value))
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(SEO_MAX_RANK_KEYWORDS)
  @ArrayUnique((keyword) => String(keyword).toLowerCase())
  @IsString({ each: true })
  @MinLength(2, { each: true })
  @MaxLength(80, { each: true })
  @Matches(NO_SEARCH_OPERATOR, { each: true })
  @ValidateBy(
    {
      name: 'printable',
      validator: {
        validate: isPrintable,
        defaultMessage: () => 'keywords cannot hold hidden characters',
      },
    },
    { each: true }
  )
  keywords: string[];
}

export class CheckSeoRanksDto extends SeoRankKeywordsDto {
  @Transform(bareDomain)
  @IsFQDN()
  @MaxLength(253)
  domain: string;

  @IsIn(Object.keys(SEO_MARKETS))
  market: SeoMarket;
}

export class UpdateSeoWebsiteDto {
  // whether the website's Google numbers are updated, and paid for, every week
  @IsBoolean()
  weekly: boolean;
}

// the website whose Google numbers to load, in one country
export class LoadSeoWebsiteDto {
  @Transform(bareDomain)
  @IsFQDN()
  @MaxLength(253)
  domain: string;

  @IsIn(Object.keys(SEO_MARKETS))
  market: SeoMarket;
}

// how many websites a workspace can watch the strength of
export const SEO_STRENGTH_MAX_SITES = 5;

// a website whose strength is watched, as bare as one numbers are loaded for
export class SeoStrengthDto {
  @Transform(bareDomain)
  @IsFQDN()
  @MaxLength(253)
  domain: string;
}

// the Domain Rating, 0 to 100, on one UTC day, written as 2027-01-31
export type SeoStrengthPoint = { day: string; rating: number };

export type SeoStrengthSite = {
  domain: string;
  // the latest, null while there is none
  rating: number | null;
  // oldest first
  points: SeoStrengthPoint[];
  // against about 30 days ago, or the first point when there is less history
  change: { by: number; days: number } | null;
};

export type SeoStrength =
  // the install has no key for it
  | { enabled: false }
  | {
      enabled: true;
      max: number;
      // the UTC day it is, which tells an old reading from a new one
      today: string;
      sites: SeoStrengthSite[];
      // the website to offer first while nothing is watched
      suggested: string | null;
    };

// a website to read. "www." stays, some sites only answer there
export class SeoWebsiteDto {
  @Transform(hostName)
  @IsFQDN()
  @MaxLength(253)
  domain: string;
}

// whether a website answers, and its icon as a data URL when it has one that
// can be shown
export type SeoWebsiteIcon =
  | { reachable: false }
  | { reachable: true; icon: string | null };

export class ListSeoLookupsDto {
  @IsIn(SEO_LOOKUP_KINDS)
  kind: SeoLookupKind;
}

// "Check every page": what a site audit can find wrong, with the words to say
// it. The screen translates them, the agent tools read them as they are
export const SEO_AUDIT_KINDS = {
  not_loading: {
    severity: 'problem',
    title: 'Page does not load',
    fix: 'Repair the page, or remove the links that lead to it.',
  },
  redirect_loop: {
    severity: 'problem',
    title: 'Page redirects in a circle',
    fix: 'Make this address lead to a page that works.',
  },
  broken_links: {
    severity: 'problem',
    title: 'Links that lead to a page that does not load',
    fix: 'Change or remove these links.',
  },
  title_missing: {
    severity: 'problem',
    title: 'Page has no title',
    fix: 'Add a short title that says what the page is about.',
  },
  text_none: {
    severity: 'problem',
    title: 'Almost no text without JavaScript',
    fix: 'Some search and AI tools do not run JavaScript. Send the main text with the page itself.',
  },
  canonical_site: {
    severity: 'problem',
    title: 'Page names another website as the original',
    fix: 'Search engines may show that website instead. Remove this unless it is on purpose.',
  },
  canonical_page: {
    severity: 'warning',
    title: 'Page names another page as the original',
    fix: 'Search engines will likely show the other page. Change this unless it is on purpose.',
  },
  redirect_chain: {
    severity: 'warning',
    title: 'Page redirects more than once',
    fix: 'Send the first address straight to the last one.',
  },
  closed: {
    severity: 'warning',
    title: 'We were refused this page',
    fix: 'It asked for a login or turned our checker away. If visitors can open it, there is nothing to change.',
  },
  busy: {
    severity: 'warning',
    title: 'Website was busy or asked us to slow down',
    fix: 'We could not read this page. Run the check again later.',
  },
  not_checked: {
    severity: 'warning',
    title: 'We could not check this page',
    fix: 'The robots.txt for this address did not load, so we did not open it. It should answer, or say it is not there.',
  },
  noindex: {
    severity: 'warning',
    title: 'Page is hidden from search engines',
    fix: 'Remove the noindex setting if people should find this page.',
  },
  title_duplicate: {
    severity: 'warning',
    title: 'Same title as another page',
    fix: 'Give each page its own title.',
  },
  title_long: {
    severity: 'warning',
    title: 'Title is too long',
    fix: 'Keep it to about 60 characters so search results can show all of it.',
  },
  description_missing: {
    severity: 'warning',
    title: 'Page has no description',
    fix: 'Add a sentence or two that sums up the page. Search results can show it.',
  },
  description_duplicate: {
    severity: 'warning',
    title: 'Same description as another page',
    fix: 'Write a different description for each page.',
  },
  heading_missing: {
    severity: 'warning',
    title: 'Page has no main heading',
    fix: 'Add one main heading (H1) that says what the page is about.',
  },
  heading_many: {
    severity: 'warning',
    title: 'Page has more than one main heading',
    fix: 'Keep one main heading (H1) and make the others smaller.',
  },
  text_little: {
    severity: 'warning',
    title: 'Very little text without JavaScript',
    fix: 'Add more text about the topic to the page itself.',
  },
  images_alt: {
    severity: 'warning',
    title: 'Images without a text description',
    fix: 'Add alt text that says what each image shows.',
  },
  language_missing: {
    severity: 'warning',
    title: 'Page does not say what language it is in',
    fix: 'Set the language on the page, for example lang="en".',
  },
  sitemap_unlinked: {
    severity: 'warning',
    title: 'In your sitemap, but no other page we read links to it',
    fix: 'Add a plain link to it from a page where visitors would look for it. We do not see links that JavaScript adds.',
  },
  sitemap_missing_page: {
    severity: 'warning',
    title: 'Not in the sitemap',
    fix: 'Add it to your sitemap, the list of pages you give search engines.',
  },
  sitemap_none: {
    severity: 'warning',
    title: 'No sitemap found',
    fix: 'Add a sitemap, a list of your pages, so search engines can find them all.',
  },
} as const;
export type SeoAuditKind = keyof typeof SEO_AUDIT_KINDS;
// read of an address that differs only after the "?", beyond those the sitemap
// lists
export const SEO_AUDIT_VERSIONS = 3;
export type SeoAuditSeverity = 'problem' | 'warning';
export type SeoAuditStatus = 'running' | 'done' | 'failed' | 'cancelled';
// detail: the number, address or reason that goes with it
export type SeoAuditFinding = { kind: SeoAuditKind; detail?: string };
export type SeoAuditIssue = {
  kind: SeoAuditKind;
  // none: it is about the site as a whole
  pages: { url: string; detail?: string }[];
};
export type SeoAuditReport = {
  // pages read, counted by the worst thing found on each
  pages: { total: number; problem: number; warning: number; fine: number };
  // why some pages were not read, null when nothing was left out
  limit: 'pages' | 'time' | 'busy' | 'variants' | null;
  // addresses robots.txt asked us not to read
  blocked: number;
  sitemap: 'read' | 'partial' | 'unreadable' | 'none';
  issues: SeoAuditIssue[];
};
export type SeoAudit = {
  id: string;
  domain: string;
  status: SeoAuditStatus;
  maxPages: number;
  pagesRead: number;
  // 0 to 100, once done
  score: number | null;
  // why it failed, written for the customer
  error: string | null;
  createdAt: string;
};
export type SeoAuditList = {
  maxPages: number;
  perDay: number;
  audits: SeoAudit[];
};
export type SeoAuditPageResult = {
  url: string;
  severity: SeoAuditSeverity | 'fine';
  findings: SeoAuditFinding[];
};
export type SeoAuditDetail = SeoAudit & {
  report: SeoAuditReport | null;
  // one page of them, in the order they were read, when one was asked for
  pages: SeoAuditPageResult[];
  page: number | null;
  pageCount: number;
};

export class ListSeoAuditPagesDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;
}

export class BuySeoCreditsDto {
  @IsIn(creditPacks.seo_credits.map((p) => p.id))
  pack: string;
}

export class ConfirmSeoCreditsDto {
  // the Stripe checkout the buyer comes back from
  @Matches(/^cs_\w{1,200}$/)
  session: string;
}

// the packs on sale and what the workspace bought, newest first
export type SeoCreditPacks = {
  packs: { id: string; credits: number; price: number }[];
  purchases: {
    id: string;
    credits: number;
    // taken back for a refund
    removedCredits: number;
    // as paid, in the currency's minor units
    amount: number;
    currency: string;
    status: string;
    createdAt: string;
  }[];
};
