import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { COMMUNITY_SITES } from '@post0/nestjs-libraries/database/prisma/seo/seo.sites';
import type { SeoSiteKind } from '@post0/nestjs-libraries/dtos/seo/seo.dto';

export const AI_RECOMMEND_QUESTION_MIN = 10;
export const AI_RECOMMEND_QUESTION_MAX = 150;
export const AI_RECOMMEND_BRAND_MAX = 80;

const EXAMPLE = 'What is the best app to schedule TikTok videos?';
export const AI_RECOMMEND_OWN_NAME =
  'Ask the question without your name, the way a buyer who has not heard of you would.';

// What a stranger types is shown on our own pages. So it has one spelling, and
// carries no address, no phone number and nothing that hides or reorders text
export const aiRecommendText = (typed: string) =>
  typed.normalize('NFKC').replace(/\s+/g, ' ').trim();

// ".js" is no address, "Node.js" is a thing people ask about
const CONTACT = [
  /:\/\/|@/,
  /[\p{L}\p{N}-]\.(?!js(?![\p{L}\p{N}]))\p{L}{2}/iu,
  /\p{Nd}([\s\p{Pd}.()+]*\p{Nd}){6}/u,
];

export const aiRecommendTextProblem = (typed: string) => {
  const text = aiRecommendText(typed);
  if (/[\p{Cf}\p{Surrogate}]/u.test(typed) || /\p{Cc}/u.test(text)) {
    return 'Take out the hidden characters and type it again.';
  }
  if (CONTACT.some((pattern) => pattern.test(text))) {
    return 'Leave out web addresses, email addresses and phone numbers.';
  }
  return null;
};

// The name as it is looked for, or nothing when it may not be shown
export const aiRecommendBrand = (typed?: string) =>
  typed && !aiRecommendTextProblem(typed)
    ? aiRecommendText(typed)
        .slice(0, AI_RECOMMEND_BRAND_MAX)
        .replace(/\p{Surrogate}/gu, '')
        .trim()
    : '';

// One spelling of a host: no ending dot, and no "www." in front of a name
export const aiRecommendHost = (hostname: string) =>
  hostname.replace(/\.$/, '').replace(/^www\.(?=.+\.)/, '');

export const AI_RECOMMEND_SHARED_SITE =
  'That is a shared site. Type your brand name so we know what to look for.';

// Many businesses have a page on one of these, so the host names none of them
const SHARED_SITES = [
  ...COMMUNITY_SITES,
  'etsy.com',
  'ebay.com',
  'amazon.com',
  'linktr.ee',
  'beacons.ai',
  'pinterest.com',
  'threads.net',
  'threads.com',
  'github.com',
  'gumroad.com',
  'substack.com',
  'apps.apple.com',
  'play.google.com',
];

export const aiRecommendSharedSite = (host: string) =>
  SHARED_SITES.includes(host.replace(/^(m|mobile)\./, ''));

// what is left of an address's name, "getacme" and "acmeapp" are acme
export const aiRecommendStem = (label: string) =>
  label.replace(/^(get|try|use|join)|(app|hq)$/g, '');

// The names a question must not say: the one typed, and the address's own
export const aiRecommendOwnNames = (label: string, brand = '') => {
  const stem = aiRecommendStem(label);
  return [
    ...(brand.length >= 2 ? [brand] : []),
    ...(label.length >= 3 ? [label] : []),
    // what is left of "webapp" is an ordinary word
    ...(stem.length >= 4 ? [stem] : []),
  ];
};

// the words of a name side by side, however they are spaced or punctuated
const says = (text: string, name: string) => {
  const parts = name.match(/[\p{L}\p{M}\p{N}]+/gu);
  return (
    !!parts &&
    new RegExp(
      `(?<![\\p{L}\\p{N}])${parts.join('[^\\p{L}\\p{N}]*')}(?![\\p{L}\\p{N}])`,
      'iu'
    ).test(text)
  );
};

// Enough to turn away gibberish and other requests. It is not a classifier
const ASKS_FOR_A_CHOICE =
  /\b(what|which|who|where|how|best|top|good|better|cheap(er|est)?|recommend\w*|suggest\w*|alternatives?|looking for|need|should|any)\b/i;

// The page and the server say the same about a question, so a visitor does not
// spend one of the day's checks to hear it
export const aiRecommendQuestionProblem = (
  question: string,
  ownNames: string[] = []
) => {
  if (/[\r\n\u2028\u2029]/.test(question.trim())) {
    return 'Write your question on one line.';
  }
  const text = aiRecommendText(question);
  if (
    text.length < AI_RECOMMEND_QUESTION_MIN ||
    text.length > AI_RECOMMEND_QUESTION_MAX
  ) {
    return `Write a question of ${AI_RECOMMEND_QUESTION_MIN} to ${AI_RECOMMEND_QUESTION_MAX} characters.`;
  }
  const unshowable = aiRecommendTextProblem(question);
  if (unshowable) {
    return unshowable;
  }
  const words = text.match(/\p{L}{2,}/gu)?.length ?? 0;
  if (words < 3 || !ASKS_FOR_A_CHOICE.test(text)) {
    return `Ask what a buyer would ask, like “${EXAMPLE}”`;
  }
  if (ownNames.some((name) => says(text, name))) {
    return AI_RECOMMEND_OWN_NAME;
  }
  return null;
};

export class AiRecommendViewDto {
  // the name to look for, when the visitor corrected it
  @IsOptional()
  @IsString()
  @MaxLength(AI_RECOMMEND_BRAND_MAX)
  brand?: string;
}

export class AiRecommendDto extends AiRecommendViewDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  site: string;

  // judged in the service, which can say why in plain words
  @IsString()
  @MaxLength(500)
  question: string;
}

export type AiRecommendResult = {
  id: string;
  site: string;
  brand: string;
  question: string;
  status: 'pending' | 'done' | 'failed';
  // null when the answer only might mean the name, and nothing could tell
  named: boolean | null;
  cited: boolean;
  // in the order the answer names them, null when they could not be listed
  brands: { name: string; own: boolean }[] | null;
  sources: { domain: string; kind: SeoSiteKind }[];
  // the start of the answer. Like the brand names it is a model's text
  excerpt: string;
  checkedAt: string;
};
