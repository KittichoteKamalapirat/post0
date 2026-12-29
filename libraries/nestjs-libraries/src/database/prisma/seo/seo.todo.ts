// The to-do list of a check: what the model is told, and what of its reply is
// kept. Pure, so both are tested on their own
import { escapeRegExp, orderBy, uniq, uniqBy } from 'lodash';
import { parse } from 'tldts';
import {
  brandKey,
  domainStem,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.matching';
import {
  insights,
  ReadAnswer,
  rivalsNamed,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.summary';
import type {
  SeoBrandKind,
  SeoSiteKind,
  SeoTodo,
  SeoTodoKind,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

export type SeoTodoInput = {
  brand: string;
  website: string;
  score: { percent: number; named_in_answers: number; answers: number } | null;
  questions: string[];
  brands: { name: string; kind: SeoBrandKind; answers: number }[];
  sources: {
    domain: string;
    kind: SeoSiteKind;
    answers: number;
    title: string | null;
    // who was named in the answers that used this site
    rivals_named: string[];
    // the questions those answers were to
    questions: string[];
  }[];
  gaps: {
    question: string;
    answers: number;
    named_instead: string[] | null;
  }[];
};

// as the model returns it, before anything is believed
export type SeoTodoDraft = {
  kind: string;
  title: string;
  why: string;
  question: string | null;
  domain: string | null;
};

export const SEO_TITLE_VERBS = [
  'Add',
  'Answer',
  'Ask',
  'Check',
  'Compare',
  'Create',
  'Explain',
  'Film',
  'Fix',
  'Make',
  'Post',
  'Publish',
  'Record',
  'Share',
  'Show',
  'Update',
  'Write',
];

const MAX_TODOS = 5;
export const MAX_OTHER_BRANDS = 10;
const MAX_TITLE = 80;
const MAX_WHY = 200;
const MAX_SOURCE_TITLE = 200;

// numbers written as words. "one" is left out, it is mostly not a count
const NUMBER_WORDS = new Map<string, number>([
  ...[
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
    'ten',
    'eleven',
    'twelve',
    'thirteen',
    'fourteen',
    'fifteen',
    'sixteen',
    'seventeen',
    'eighteen',
    'nineteen',
    'twenty',
  ].map((word, index): [string, number] => [word, index + 2]),
  ['zero', 0],
  ['thirty', 30],
  ['forty', 40],
  ['fifty', 50],
  ['sixty', 60],
  ['seventy', 70],
  ['eighty', 80],
  ['ninety', 90],
  ['hundred', 100],
  ['hundreds', 100],
  ['thousand', 1000],
  ['thousands', 1000],
  ['million', 1000000],
  ['millions', 1000000],
  ['twice', 2],
  ['double', 2],
  ['doubles', 2],
  ['doubled', 2],
  ['dozen', 12],
  ['dozens', 12],
  // of the answers, so half is 50 percent
  ['half', 50],
]);

// "can get you named" is a possibility, "gets you named" a promise
const UNHEDGED = String.raw`(?<!\b(?:can|may|might|could)\s(?:also\s)?(?:help\s(?:you\s)?)?)`;
// being said by name in an AI answer
const NAMED = String.raw`(?:named|names?|naming|recommend\w*|mention\w*|cite[ds]?|listed|lists? you|rank\w*|appear\w*|shows? up|shown|found|seen|featured|suggested|picked|chosen|included)`;
const ASSISTANT = String.raw`(?:AI|ChatGPT|Gemini|Google|assistants?)`;

const PROMISES = [
  // that it is certain
  /guarantee/i,
  new RegExp(String.raw`\bensur\w*\b[^.!?]{0,60}\b${NAMED}\b`, 'i'),
  // what will happen
  new RegExp(
    String.raw`(?:\bwill\b|['’]ll\b|\bgoing to\b)\s+(?:[\p{L}'’]+\s+){0,4}?${NAMED}\b`,
    'iu'
  ),
  // that doing it gets them named
  new RegExp(
    UNHEDGED +
      String.raw`\b(?:makes?|making|gets?|getting|helps?|helping)\s+${ASSISTANT}\s+(?:to\s+)?(?:start\s+)?(?:name|recommend|mention|cite|list|rank|show|pick|choose|include|feature)\w*\b`,
    'i'
  ),
  new RegExp(
    UNHEDGED +
      String.raw`\b(?:(?:gets?|makes?)\s+you|helps?\s+you\s+(?:to\s+)?(?:get|be|become))\s+(?:named|mentioned|recommended|cited|listed|ranked|featured|picked)\b`,
    'i'
  ),
  // that the odds or the place go up
  /\b(doubl|tripl|multipl)\w*\s+(your\s+|the\s+)?(chances?|odds)\b/i,
  new RegExp(
    UNHEDGED +
      String.raw`\b(?:boost|raise|improve|increase)s?\s+(?:your\s+|the\s+)?(?:chances?|odds)\b`,
    'i'
  ),
  /\brank(s|ed|ing)?\s+(you\s+)?(first|higher|top)\b/i,
  /\bnumber one\b|#\s?1\b/i,
  /\b(boost|raise|improve|increase)s?\s+your\s+(\w+\s+)?(rank|ranking|score)\b/i,
];

// so many times another amount, which no count of a check says
const RATIO =
  /\b(?:(?:twice|half) as|(?:twice|double[sd]?) (?:the|your)|(?:\d+|two|three|four|five|ten) times (?:as|more|less|fewer|the)|\d+x (?:as|more|the|your))\b/i;

const oneLine = (text: string) => (text || '').replace(/\s+/g, ' ').trim();

// cut between words, so that nothing reads as half of one
const cut = (text: string, max: number) =>
  text.length <= max
    ? text
    : `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;

export const todoInput = (
  check: { brand: string; domain: string },
  competitors: { name: string; domain?: string }[],
  answers: ReadAnswer[]
): SeoTodoInput => {
  const { score, brands, sources, gaps } = insights(
    answers,
    check,
    competitors
  );
  const answered = answers.filter((a) => a.status === 'answered');
  const others = brands.filter((p) => p.kind === 'other');

  return {
    brand: check.brand,
    website: check.domain,
    score: score && {
      percent: score.percent,
      named_in_answers: score.mentioned,
      answers: score.answered,
    },
    questions: uniq(answers.map((a) => a.question)),
    brands: brands
      .filter((p) => p.kind !== 'other' || others.indexOf(p) < MAX_OTHER_BRANDS)
      .map(({ name, kind, count }) => ({ name, kind, answers: count })),
    sources: sources.map(({ domain, kind, count, title }) => {
      const used = answered.filter((a) =>
        a.citations.some((p) => p.domain === domain)
      );
      return {
        domain,
        kind,
        answers: count,
        // a page's title is a stranger's text, so only so much of it goes out
        title: title && cut(oneLine(title), MAX_SOURCE_TITLE),
        rivals_named: uniq(
          used.flatMap((a) => rivalsNamed(a).map((p) => p.name))
        ),
        questions: uniq(used.map((a) => a.question)),
      };
    }),
    gaps: gaps.map(({ question, brands }) => ({
      question,
      answers: answered.filter((a) => a.question === question).length,
      named_instead: brands,
    })),
  };
};

// a number written inside a word, as in "B2B", is part of a name
const numbersIn = (text: string) => [
  ...[...text.matchAll(/(?<![\p{L}\d.,])\d+(?:[.,]\d+)*/gu)].map(([n]) =>
    Number(n.replace(/,/g, ''))
  ),
  ...[
    ...text
      .toLowerCase()
      .replace(/\bdouble[- ]check/g, ' ')
      .matchAll(/\p{L}+/gu),
  ].flatMap(([word]) => NUMBER_WORDS.get(word) ?? []),
];

// what a number may rest on: the counts of the check and what its questions
// say, never the title of a page
const supported = ({ score, brands, sources, gaps, questions }: SeoTodoInput) =>
  new Set([
    ...(score ? [score.percent, score.named_in_answers, score.answers] : []),
    ...[...brands, ...sources, ...gaps].map((p) => p.answers),
    ...questions.flatMap(numbersIn),
  ]);

// a number inside a name, as in "7-Eleven", claims nothing
const withoutNames = (
  text: string,
  { website, brands, sources }: SeoTodoInput
) =>
  orderBy(
    [website, ...brands.map((p) => p.name), ...sources.map((p) => p.domain)],
    'length',
    'desc'
  )
    .filter(
      (name) => /\p{L}/u.test(name) && !NUMBER_WORDS.has(name.toLowerCase())
    )
    .reduce(
      (left, name) =>
        left.replace(
          new RegExp(
            `(?<![\\p{L}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{N}])`,
            'giu'
          ),
          ' '
        ),
      text
    );

const sameQuestion = (text: string) =>
  oneLine(text)
    .toLowerCase()
    .replace(/[?.!]+$/, '');

const siteName = (text: string) =>
  oneLine(text)
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '');

// what a mail program makes a link of: a scheme, "www.", or a bare name with a
// real ending, so not "e.g.", "3.5" or "Node.js"
const ADDRESS =
  /(?:[a-z][a-z0-9+.-]*:\/\/|\bwww\.)\S+|[\p{L}\p{M}\p{N}-]+(?:\.[\p{L}\p{M}\p{N}-]+)+(?:[/?#]\S*)?/giu;

const addressesIn = (text: string) =>
  [...text.matchAll(ADDRESS)].flatMap(([found]) => {
    const address = found.toLowerCase().replace(/[^\p{L}\p{N}/]+$/u, '');
    const rest = address
      .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
      .replace(/^www\./, '');
    const [host, ...path] = rest.split(/[/?#]/);
    return rest !== address || parse(host).isIcann
      ? [{ host, path: path.join('/') }]
      : [];
  });

// Anything on the customer's own site may be named. Anywhere else only the bare
// domain of a source, or one the customer typed, never a page the model chose
const hasForeignAddress = (said: string, input: SeoTodoInput) => {
  const own = siteName(input.website);
  const typed = [
    ...input.questions,
    ...input.brands.filter((p) => p.kind !== 'other').map((p) => p.name),
  ];
  const known = new Set([
    ...input.sources.map((p) => siteName(p.domain)),
    ...typed.flatMap(addressesIn).map((p) => p.host),
  ]);
  return addressesIn(said).some(
    ({ host, path }) =>
      host !== own && !host.endsWith(`.${own}`) && (!known.has(host) || !!path)
  );
};

const startsWithVerb = (title: string) =>
  SEO_TITLE_VERBS.includes(title.split(' ')[0]);

// The one reference an item must have, and everything it says, checked against
// what the model was given. Undefined drops it
const keep = (
  draft: SeoTodoDraft,
  input: SeoTodoInput,
  numbers: Set<number>
): Omit<SeoTodo, 'id'> | undefined => {
  const question = draft.question
    ? input.questions.find(
        (p) => sameQuestion(p) === sameQuestion(draft.question!)
      )
    : undefined;
  const source = draft.domain
    ? input.sources.find((p) => p.domain === siteName(draft.domain!))
    : undefined;
  // one made up reference spoils the item, even beside a real one
  if ((draft.question && !question) || (draft.domain && !source)) {
    return;
  }

  let reference: { question?: string; domain?: string };
  let title = oneLine(draft.title);
  switch (draft.kind as SeoTodoKind) {
    case 'video':
    case 'post':
    case 'page':
      if (!question) {
        return;
      }
      reference = { question };
      break;
    case 'listing':
      // a site somebody can be asked at, that others are on: not their own, not
      // a rival's and not a community
      if (
        source?.kind !== 'other' ||
        !source.rivals_named.length ||
        // later.com belongs to Later, which will not list a rival
        input.brands.some(
          (p) =>
            brandKey(p.name) ===
            brandKey(domainStem(source.domain) || source.domain)
        )
      ) {
        return;
      }
      reference = { domain: source.domain };
      title = `Ask to be added to ${source.domain}`;
      break;
    case 'community':
      // nobody adds you to a community, but anyone can answer there
      if (
        source?.kind !== 'community' ||
        !source.rivals_named.length ||
        !question ||
        !source.questions.includes(question)
      ) {
        return;
      }
      reference = { question, domain: source.domain };
      title = `Answer this question on ${source.domain}`;
      break;
    case 'site':
      if (!question && !source) {
        return;
      }
      reference = question ? { question } : { domain: source!.domain };
      break;
    default:
      return;
  }

  const why = oneLine(draft.why);
  const said = `${title} ${why}`;
  if (
    !why ||
    !startsWithVerb(title) ||
    PROMISES.some((p) => p.test(said)) ||
    RATIO.test(said) ||
    hasForeignAddress(said, input) ||
    numbersIn(withoutNames(said, input)).some((n) => !numbers.has(n))
  ) {
    return;
  }

  return {
    kind: draft.kind as SeoTodoKind,
    title: cut(title, MAX_TITLE),
    why: cut(why, MAX_WHY),
    ...reference,
  };
};

export const keepTodos = (
  drafts: SeoTodoDraft[],
  input: SeoTodoInput
): SeoTodo[] => {
  const numbers = supported(input);
  const kept = drafts.flatMap((draft) => keep(draft, input, numbers) || []);

  return uniqBy(
    kept,
    ({ kind, question, domain }) => `${kind} ${question || ''} ${domain || ''}`
  )
    .slice(0, MAX_TODOS)
    .map((todo, index) => ({ id: String(index + 1), ...todo }));
};
