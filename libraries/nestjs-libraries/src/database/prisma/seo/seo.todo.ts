// The to-do list of a check: what the model is told, and what of its reply is
// kept. Pure, so both are tested on their own
import { uniq, uniqBy } from 'lodash';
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
const MAX_OTHER_BRANDS = 10;
const MAX_TITLE = 80;
const MAX_WHY = 200;

const NUMBER_WORDS = [
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];

const PROMISES = [
  /guarantee/i,
  /\bwill\s+(\w+\s+){0,3}?(rank|name|mention|recommend|cite|list|appear|show up)\b/i,
  /\bgets?\s+you\s+(named|mentioned|recommended|cited|listed|ranked)\b/i,
  /\brank(s|ed|ing)?\s+(you\s+)?(first|higher|top)\b/i,
  /\bnumber one\b|#\s?1\b/i,
  /\b(boost|raise|improve|increase)s?\s+your\s+(\w+\s+)?(rank|ranking|score)\b/i,
];

export const todoInput = (
  check: { brand: string; domain: string },
  competitors: { name: string; domain?: string }[],
  answers: ReadAnswer[]
): SeoTodoInput => {
  const { score, brands, sources, gaps } = insights(answers, check, competitors);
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
      .filter(
        (p) => p.kind !== 'other' || others.indexOf(p) < MAX_OTHER_BRANDS
      )
      .map(({ name, kind, count }) => ({ name, kind, answers: count })),
    sources: sources.map(({ domain, kind, count, title }) => ({
      domain,
      kind,
      answers: count,
      title,
      rivals_named: uniq(
        answered
          .filter((a) => a.citations.some((p) => p.domain === domain))
          .flatMap((a) => rivalsNamed(a).map((p) => p.name))
      ),
    })),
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
  ...[...text.toLowerCase().matchAll(/\p{L}+/gu)].flatMap(([word]) => {
    const index = NUMBER_WORDS.indexOf(word);
    return index < 0 ? [] : [index + 2];
  }),
];

const oneLine = (text: string) => (text || '').replace(/\s+/g, ' ').trim();

// cut between words, so that nothing reads as half of one
const cut = (text: string, max: number) =>
  text.length <= max
    ? text
    : `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;

const sameQuestion = (text: string) =>
  oneLine(text).toLowerCase().replace(/[?.!]+$/, '');

const siteName = (text: string) =>
  oneLine(text)
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '');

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
      // a place others are on, not their own site or a rival's
      if (
        !source ||
        !['community', 'other'].includes(source.kind) ||
        !source.rivals_named.length
      ) {
        return;
      }
      reference = { domain: source.domain };
      title = `Ask to be added to ${source.domain}`;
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
    numbersIn(said).some((n) => !numbers.has(n))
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
  const numbers = new Set(numbersIn(JSON.stringify(input)));
  const kept = drafts.flatMap((draft) => keep(draft, input, numbers) || []);

  return uniqBy(
    kept,
    ({ kind, question, domain }) => `${kind} ${question || domain || ''}`
  )
    .slice(0, MAX_TODOS)
    .map((todo, index) => ({ id: String(index + 1), ...todo }));
};
