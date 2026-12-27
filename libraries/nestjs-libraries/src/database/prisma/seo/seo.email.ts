// The words of the weekly email, pure so they are tested on their own. Every
// name, question and sentence from the customer or a model is escaped
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { intersectionBy } from 'lodash';
import {
  brandKey,
  BrandMatch,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.matching';
import {
  rivalsNamed,
  scoreOf,
  tally,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.summary';
import {
  emailButton,
  emailLink,
  emailParagraph,
  escapeHtml,
  siteUrl,
} from '@post0/nestjs-libraries/emails/email.templates';
import type { SeoTodo } from '@post0/nestjs-libraries/dtos/seo/seo.dto';

dayjs.extend(utc);

// one run of a weekly check
export type WeekRun = {
  checkId: string;
  // nothing could be asked, and nothing was charged
  failed: boolean;
  createdAt: Date;
  answers: {
    question: string;
    engine: string;
    status: string;
    brands: BrandMatch[];
    others: string[] | null;
  }[];
};

// html goes inside the layout every email has, text is the bell's line
export type SeoEmail = { subject: string; html: string; text: string };

// runs are 7 days apart, so a longer gap means a week was missed
const ABOUT_A_WEEK = 10 * 24 * 60 * 60 * 1000;
const MAX_TODOS = 3;
const MAX_NEW_BRANDS = 5;

const day = (date: Date) => dayjs.utc(date).format('D MMM');
const strong = (text: string) => `<strong>${escapeHtml(text)}</strong>`;
const heading = (text: string) =>
  emailParagraph(`<strong>${escapeHtml(text)}</strong>`);
const list = (items: string[]) =>
  `<ul style="margin:0 0 18px;padding-left:20px">${items
    .map((item) => `<li style="margin:0 0 8px">${item}</li>`)
    .join('')}</ul>`;

// the layout centers its body, which a list cannot be read in
const page = (
  brand: string,
  body: string,
  button: { label: string; path: string }
) =>
  `<div style="text-align:left">${body}</div>${emailButton(
    button.label,
    `${siteUrl()}${button.path}`
  )}<p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#6b6f70">You get this because the weekly AI check for ${escapeHtml(
    brand
  )} is on. ${emailLink(
    'Stop getting it yourself',
    `${siteUrl()}/profile`
  )}, or ${emailLink('turn it off for everyone', `${siteUrl()}/seo`)}.</p>`;

const tracked = ({ answers }: WeekRun, questions: string[]) =>
  answers.filter((a) => questions.includes(a.question));

// The questions that named the customer in `now` only. An assistant that gave no
// answer says nothing either way, so only those that answered both times count
const newlyNamed = (now: WeekRun, before: WeekRun, questions: string[]) =>
  questions.filter((question) => {
    const [a, b] = [now, before].map((run) =>
      tracked(run, [question]).filter((x) => x.status === 'answered')
    );
    const both = intersectionBy(a, b, 'engine').map((x) => x.engine);
    const [named, namedBefore] = [a, b].map(
      (answers) => tally(answers.filter((x) => both.includes(x.engine))).named
    );
    return named && !namedBefore;
  });

// Brands that are in this run's answers and were in none of the last one's.
// One the model found is only new when the model read every answer last time
const newBrands = (now: WeekRun, before: WeekRun, questions: string[]) => {
  const answered = (run: WeekRun) =>
    tracked(run, questions).filter((a) => a.status === 'answered');
  const known = new Set(
    answered(before)
      .flatMap(rivalsNamed)
      .map((p) => brandKey(p.name))
  );
  const readAll = answered(before).every((a) => a.others);
  const found = new Map(
    answered(now)
      .flatMap(rivalsNamed)
      .filter((p) => p.kind === 'listed' || readAll)
      .filter((p) => !known.has(brandKey(p.name)))
      .map((p) => [brandKey(p.name), p.name])
  );
  return [...found.values()].slice(0, MAX_NEW_BRANDS);
};

export const weeklyEmail = (
  thisWeek: WeekRun & { todos: SeoTodo[] },
  lastWeek: WeekRun | null,
  tracker: { brand: string; questions: string[]; nextRunAt: Date }
): SeoEmail => {
  const { brand, questions } = tracker;
  const link = `${siteUrl()}/seo?result=${thisWeek.checkId}`;
  const email = (subject: string, body: string): SeoEmail => ({
    subject,
    html: page(brand, body, {
      label: 'See this check',
      path: `/seo?result=${thisWeek.checkId}`,
    }),
    text: `${subject} ${link}`,
  });

  if (thisWeek.failed) {
    return email(
      'We could not check your AI score this week',
      emailParagraph(
        `No assistant could answer about ${strong(
          brand
        )} this week, and you were not charged. The next check is on ${day(
          tracker.nextRunAt
        )}.`
      )
    );
  }

  const score = scoreOf(tracked(thisWeek, questions));
  if (!score) {
    return email(
      'No AI answers to your questions this week',
      emailParagraph(
        `No assistant gave an answer to your questions about ${strong(
          brand
        )} this week, so there is no score.`
      )
    );
  }

  const previous = lastWeek && scoreOf(tracked(lastWeek, questions));
  const recent =
    !!lastWeek &&
    thisWeek.createdAt.getTime() - lastWeek.createdAt.getTime() < ABOUT_A_WEEK;
  let moved = 'first week';
  if (previous) {
    const { percent } = previous;
    moved =
      score.percent > percent
        ? `up from ${percent}%`
        : score.percent < percent
        ? `down from ${percent}%`
        : recent
        ? 'same as last week'
        : 'no change';
  }

  const gained = previous ? newlyNamed(thisWeek, lastWeek!, questions) : [];
  const lost = previous ? newlyNamed(lastWeek!, thisWeek, questions) : [];
  const brands = previous ? newBrands(thisWeek, lastWeek!, questions) : [];
  const todos = thisWeek.todos.slice(0, MAX_TODOS);

  return email(
    `Your AI score this week: ${score.percent}% (${moved})`,
    [
      emailParagraph(
        `AI named ${strong(brand)} in ${score.mentioned} of ${
          score.answered
        } answers.`
      ),
      emailParagraph(
        previous
          ? `${recent ? 'Last week' : `On ${day(lastWeek!.createdAt)}`}: ${
              previous.percent
            }%.`
          : 'This is your first week, so there is nothing to compare yet.'
      ),
      gained.length
        ? heading('Questions you gained') + list(gained.map(escapeHtml))
        : '',
      lost.length
        ? heading('Questions you lost') + list(lost.map(escapeHtml))
        : '',
      brands.length
        ? emailParagraph(
            `New this week in AI answers: ${escapeHtml(brands.join(', '))}.`
          )
        : '',
      // a reason can say "this question", so the question goes with it
      todos.length
        ? heading('What to do next') +
          list(
            todos.map(({ title, question, why }) =>
              [
                strong(title),
                ...(question ? [`“${escapeHtml(question)}”`] : []),
                escapeHtml(why),
              ].join('<br />')
            )
          )
        : '',
    ].join('')
  );
};

// said once, when the workspace cannot pay for a week
export const pausedEmail = (
  tracker: { brand: string; weeklyCredits: number },
  credits: { left: number; monthly: boolean }
): SeoEmail => {
  const subject = 'Your weekly AI check is paused';

  return {
    subject,
    html: page(
      tracker.brand,
      emailParagraph(
        `There are not enough credits for this week's check of ${strong(
          tracker.brand
        )}. A week uses up to ${tracker.weeklyCredits} credits and you have ${
          credits.left
        }.`
      ) +
        emailParagraph(
          credits.monthly
            ? 'It starts again by itself once you have enough, for example when your monthly credits renew.'
            : 'Free credits are given once. With a plan that has monthly credits, the check starts again.'
        ),
      credits.monthly
        ? { label: 'Open SEO', path: '/seo' }
        : { label: 'See plans', path: '/billing' }
    ),
    text: `${subject}: not enough credits. ${siteUrl()}/seo`,
  };
};
