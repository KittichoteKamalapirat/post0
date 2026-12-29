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
import type {
  SeoRankPoint,
  SeoRankTracking,
  SeoTodo,
  SeoTrackedKeyword,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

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

// what an email says about a week of rank tracking
export type RankWeek = Pick<
  SeoRankTracking,
  'domain' | 'latest' | 'rows' | 'nextRunAt'
> & {
  // the country searched, as the product names it, and how far down
  place: string;
  depth: number;
};

// runs are 7 days apart, so a longer gap means a week was missed
const ABOUT_A_WEEK = 10 * 24 * 60 * 60 * 1000;
const MAX_TODOS = 3;
const MAX_NEW_BRANDS = 5;

// the longest gap between two checks that still says a keyword moved
const COMPARED_DAYS = 14;

const day = (date: Date) => dayjs.utc(date).format('D MMMM');
const strong = (text: string) => `<strong>${escapeHtml(text)}</strong>`;
const heading = (text: string) =>
  emailParagraph(`<strong>${escapeHtml(text)}</strong>`);
const list = (items: string[]) =>
  `<ul style="margin:0 0 18px;padding-left:20px">${items
    .map((item) => `<li style="margin:0 0 8px">${item}</li>`)
    .join('')}</ul>`;

// the tabs that hold each switch: a bare /seo can open the overview
const AI = '/seo?tab=ai';
const RANKS = '/seo?tab=ranks';
const OVERVIEW = '/seo?tab=overview';

// what is on for an email to be sent, and where everyone can turn it off
type Source = { name: string; what: string; path: string };
const aiCheck = (brand: string): Source => ({
  name: 'AI check',
  what: `the weekly AI check for ${escapeHtml(brand)}`,
  path: AI,
});
const rankTracking = (domain: string): Source => ({
  name: 'rank tracking',
  what: `weekly rank tracking for ${escapeHtml(domain)}`,
  path: RANKS,
});

// the layout centers its body, which a list cannot be read in
const page = (
  sources: Source[],
  body: string,
  button: { label: string; path: string }
) => {
  const off =
    sources.length > 1
      ? `turn off the ${sources
          .map((p) => emailLink(p.name, `${siteUrl()}${p.path}`))
          .join(' or ')} for everyone`
      : emailLink('turn it off for everyone', `${siteUrl()}${sources[0].path}`);
  return `<div style="text-align:left">${body}</div>${emailButton(
    button.label,
    `${siteUrl()}${button.path}`
  )}<p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#6b6f70">You get this because ${sources
    .map((p) => p.what)
    .join(' and ')} ${sources.length > 1 ? 'are' : 'is'} on. ${emailLink(
    'Stop getting it yourself',
    `${siteUrl()}/profile`
  )}, or ${off}.</p>`;
};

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

const spot = (point: SeoRankPoint, depth: number) =>
  point.status === 'ranked'
    ? `at ${point.position}`
    : `not in the top ${depth}`;

// a keyword that was compared and moved, or that there is something to say of
const movedLine = (
  { keyword, change, current, previous }: SeoTrackedKeyword,
  depth: number
) => {
  const name = escapeHtml(keyword);
  if (current?.status === 'failed') {
    return `${name}: could not be checked, and you were not charged for it`;
  }
  // added since the last check, or said together with the others that stayed
  if (!current || change === 'same') {
    return '';
  }
  const ranked = current.status === 'ranked';
  if (change === 'new') {
    return `${name}: ${spot(current, depth)}, checked for the first time`;
  }
  if (change === 'unknown') {
    return ranked || !current.unread
      ? `${name}: ${spot(current, depth)}`
      : `${name}: not found, but some results could not be read`;
  }
  if (!ranked) {
    return `${name}: no longer in the top ${depth}, it was at ${
      previous!.position
    }`;
  }
  return previous!.status === 'ranked'
    ? `${name}: ${change} from ${previous!.position} to ${current.position}`
    : `${name}: now at ${current.position}, it was not in the top ${depth}`;
};

// a check found weeks ago is no longer what a keyword moved from
const recent = (row: SeoTrackedKeyword): SeoTrackedKeyword =>
  row.previous &&
  dayjs(row.current?.date).diff(row.previous.date, 'day') > COMPARED_DAYS
    ? { ...row, change: row.change ? 'unknown' : null }
    : row;

// The Google rank part of an email, or all of it. Its summary is safe for a
// subject line, as it holds numbers only
const rankPart = ({
  domain,
  place,
  depth,
  latest,
  rows: tracked,
  nextRunAt,
}: RankWeek) => {
  if (latest?.status === 'failed') {
    return {
      summary: 'We could not check your Google rank this week',
      body: emailParagraph(
        `We could not check Google for ${strong(
          domain
        )} this week, and you were not charged. The next check is on ${day(
          new Date(nextRunAt)
        )}.`
      ),
    };
  }

  const rows = tracked.map(recent);
  const count = (change: string) =>
    rows.filter((p) => p.change === change).length;
  const moves = [
    [count('up'), 'up'],
    [count('down'), 'down'],
  ]
    .filter(([n]) => n)
    .map(([n, way]) => `${n} ${way}`)
    .join(', ');
  const stayed = rows.filter((p) => p.change === 'same');
  const lines = rows.map((row) => movedLine(row, depth)).filter(Boolean);
  const unchanged = !moves && stayed.length && !lines.length;

  return {
    summary: `Your Google rank this week${
      moves ? `: ${moves}` : unchanged ? ': no change' : ''
    }`,
    body: [
      emailParagraph(
        `${strong(domain)} on Google, ${escapeHtml(place)}, checked on ${day(
          new Date(latest!.date)
        )}.`
      ),
      lines.length ? list(lines) : '',
      stayed.length
        ? emailParagraph(
            `No change: ${stayed
              .map((p) => `${escapeHtml(p.keyword)} ${spot(p.current!, depth)}`)
              .join('; ')}.`
          )
        : '',
    ].join(''),
  };
};

// what a weekly update of a website's Google numbers found
export type WebsiteWeek = {
  domain: string;
  place: string;
  latest: { month: Date; keywords: number; visits: number };
  // the month before, null in the first one
  previous: { month: Date; keywords: number; visits: number } | null;
};

const count = (value: number) => value.toLocaleString('en-US');

// how a number moved since the month before, in brackets after it
const since = (now: number, before: number | undefined, month?: Date) => {
  if (before === undefined) {
    return '';
  }
  const then = `than in ${dayjs.utc(month).format('MMMM')}`;
  const by = now - before;
  return by
    ? ` (${count(Math.abs(by))} ${by > 0 ? 'more' : 'fewer'} ${then})`
    : ` (the same as in ${dayjs.utc(month).format('MMMM')})`;
};

// The website part of a weekly email. It goes with one of the two weekly emails
// and is none of its own
const websitePart = ({ domain, place, latest, previous }: WebsiteWeek) => {
  const searches = `${count(latest.keywords)} ${
    latest.keywords === 1 ? 'search' : 'searches'
  }`;
  return {
    body: [
      heading('Your website on Google'),
      emailParagraph(
        `${strong(domain)} on Google, ${escapeHtml(
          place
        )}, shows up for ${searches}${since(
          latest.keywords,
          previous?.keywords,
          previous?.month
        )}. Estimated visits a month: ${count(latest.visits)}${since(
          latest.visits,
          previous?.visits,
          previous?.month
        )}.`
      ),
      emailParagraph(
        'An estimate from search positions, not your real traffic.'
      ),
      emailParagraph(
        emailLink('See your website numbers', `${siteUrl()}${OVERVIEW}`)
      ),
    ].join(''),
    text: `Your website shows up for ${searches} on Google ${siteUrl()}${OVERVIEW}`,
  };
};

// the rank part goes along when the workspace tracks ranks too, so that a week
// is one email
export const weeklyEmail = (
  thisWeek: WeekRun & { todos: SeoTodo[] },
  lastWeek: WeekRun | null,
  tracker: { brand: string; questions: string[]; nextRunAt: Date },
  rank?: RankWeek | null,
  website?: WebsiteWeek | null
): SeoEmail => {
  const { brand, questions } = tracker;
  const link = `${siteUrl()}/seo?result=${thisWeek.checkId}`;
  const also = rank && rankPart(rank);
  const site = website && websitePart(website);
  const email = (subject: string, body: string): SeoEmail => ({
    subject,
    html: page(
      [aiCheck(brand), ...(rank ? [rankTracking(rank.domain)] : [])],
      body +
        (also
          ? heading('Google rank') +
            also.body +
            emailParagraph(
              emailLink('See your rank tracking', `${siteUrl()}${RANKS}`)
            )
          : '') +
        (site?.body ?? ''),
      {
        label: 'See this check',
        path: `/seo?result=${thisWeek.checkId}`,
      }
    ),
    text: `${subject} ${link}${
      also ? ` ${also.summary} ${siteUrl()}${RANKS}` : ''
    }${site ? ` ${site.text}` : ''}`,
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
  let moved = '';
  if (previous) {
    const { percent } = previous;
    moved =
      score.percent > percent
        ? ` (up from ${percent}%)`
        : score.percent < percent
        ? ` (down from ${percent}%)`
        : recent
        ? ' (same as last week)'
        : ' (no change)';
  }

  const gained = previous ? newlyNamed(thisWeek, lastWeek!, questions) : [];
  const lost = previous ? newlyNamed(lastWeek!, thisWeek, questions) : [];
  const brands = previous ? newBrands(thisWeek, lastWeek!, questions) : [];
  const todos = thisWeek.todos.slice(0, MAX_TODOS);

  return email(
    `Your AI score this week: ${score.percent}%${moved}`,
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
          : 'There is no earlier score to compare with yet.'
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

// a week of rank tracking for a workspace with no weekly AI email to carry it
export const rankEmail = (
  rank: RankWeek,
  website?: WebsiteWeek | null
): SeoEmail => {
  const { summary, body } = rankPart(rank);
  const site = website && websitePart(website);
  return {
    subject: summary,
    html: page([rankTracking(rank.domain)], body + (site?.body ?? ''), {
      label: 'See your rank tracking',
      path: RANKS,
    }),
    text: `${summary} ${siteUrl()}${RANKS}${site ? ` ${site.text}` : ''}`,
  };
};

// What comes after credits run out. canBuy says packs of them are sold, on the
// page at path
const resumes = (
  { monthly, canBuy }: { monthly: boolean; canBuy?: boolean },
  what: string,
  path: string
) =>
  emailParagraph(
    monthly
      ? 'It starts again by itself once you have enough, for example when your monthly credits renew.'
      : `Free credits are given once. With a plan that has monthly credits${
          canBuy
            ? `, or if you ${emailLink(
                'get more credits',
                `${siteUrl()}${path}`
              )}`
            : ''
        }, ${what} starts again.`
  );

export const rankPausedEmail = (
  tracker: { domain: string; weeklyCredits: number },
  credits: { left: number; monthly: boolean; canBuy?: boolean }
): SeoEmail => {
  const subject = 'Your weekly Google rank tracking is paused';

  return {
    subject,
    html: page(
      [rankTracking(tracker.domain)],
      emailParagraph(
        `There are not enough credits for this week's rank check of ${strong(
          tracker.domain
        )}. A week uses up to ${tracker.weeklyCredits} ${
          tracker.weeklyCredits === 1 ? 'credit' : 'credits'
        } and you have ${credits.left}.`
      ) + resumes(credits, 'rank tracking', RANKS),
      credits.monthly
        ? { label: 'Open rank tracking', path: RANKS }
        : { label: 'See plans', path: '/billing' }
    ),
    text: `${subject}: not enough credits. ${siteUrl()}${RANKS}`,
  };
};

// said once, when the workspace cannot pay for a week
export const pausedEmail = (
  tracker: { brand: string; weeklyCredits: number },
  credits: { left: number; monthly: boolean; canBuy?: boolean }
): SeoEmail => {
  const subject = 'Your weekly AI check is paused';

  return {
    subject,
    html: page(
      [aiCheck(tracker.brand)],
      emailParagraph(
        `There are not enough credits for this week's check of ${strong(
          tracker.brand
        )}. A week uses up to ${tracker.weeklyCredits} credits and you have ${
          credits.left
        }.`
      ) + resumes(credits, 'the check', AI),
      credits.monthly
        ? { label: 'Open SEO', path: AI }
        : { label: 'See plans', path: '/billing' }
    ),
    text: `${subject}: not enough credits. ${siteUrl()}${AI}`,
  };
};
