'use client';

import { FC, ReactNode, useId, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Chevron } from '@post0/frontend/components/design/result';
import { Working } from '@post0/frontend/components/design/working';
import { RowLink } from '@post0/frontend/components/seo/seo.insights';
import {
  marketLabel,
  seoDate,
} from '@post0/frontend/components/seo/seo.lookups';
import { plain } from '@post0/frontend/components/seo/seo.weekly';
import { figure, SeoPlanStep } from '@post0/frontend/components/seo/seo.plan';
import {
  SeoFirstRun,
  SeoQuestion,
} from '@post0/frontend/components/seo/seo.first';
import {
  SeoPlan,
  SeoPlanItem,
  SeoVerdicts,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

const QUESTIONS: SeoQuestion[] = ['ai', 'google', 'site'];
const WEEK = 7 * 24 * 60 * 60 * 1000;
const TONES = {
  bad: 'text-post0-accent',
  middle: 'text-post0-amber-ink',
  good: 'text-post0-green-ink',
  unknown: 'text-post0-muted',
  neutral: 'text-post0-ink',
};

type Said = [string, keyof typeof TONES];

// the advice there is to give: loading numbers is none once a load found none
export const adviceOf = ({ next, more, verdicts }: SeoPlan) =>
  [...next, ...more].filter(
    (p) => p.kind !== 'load_website' || verdicts.google.kind !== 'not_yet'
  );

// The step of each answer: the biggest advice of its area that is about the
// website and brand the answers are about. None while the answer is still out
export const answerSteps = (plan: SeoPlan, waiting: SeoQuestion[] = []) => {
  const { verdicts } = plan;
  const brand = 'brand' in verdicts.ai ? verdicts.ai.brand : null;
  const about = (item: SeoPlanItem) => {
    if ('domain' in item) {
      return (
        !verdicts.domain ||
        item.domain.replace(/^www\./, '') === verdicts.domain
      );
    }
    return !('brand' in item) || !brand || item.brand === brand;
  };
  const items = adviceOf(plan);
  const stepOf = (question: SeoQuestion) =>
    waiting.includes(question) || verdicts[question].kind === 'checking'
      ? undefined
      : items.find((p) => p.source === question && about(p));

  return { ai: stepOf('ai'), google: stepOf('google'), site: stepOf('site') };
};

// the short coloured answer to each question
const useShortAnswers = () => {
  const t = useT();
  const unchecked: Said = [
    t('seo_plan_not_checked', 'Not checked yet'),
    'unknown',
  ];
  const checking: Said = [t('seo_three_checking', 'Still checking'), 'unknown'];
  const notYet: Said = [t('seo_three_not_yet', 'Not yet'), 'bad'];

  return {
    checking,
    ai: (verdict: SeoVerdicts['ai']): Said => {
      switch (verdict.kind) {
        case 'unchecked':
          return unchecked;
        case 'checking':
          return checking;
        case 'not_yet':
          return notYet;
        case 'sometimes':
          return [
            t(
              'seo_three_ai_sometimes',
              'Sometimes, {{named}} of {{count}} answers',
              { named: verdict.named, count: verdict.answered }
            ),
            'middle',
          ];
        case 'yes':
          return [
            t('seo_three_ai_yes', 'Yes, in {{named}} of {{count}} answers', {
              named: verdict.named,
              count: verdict.answered,
            }),
            'good',
          ];
      }
    },
    google: (verdict: SeoVerdicts['google']): Said => {
      switch (verdict.kind) {
        case 'unchecked':
          return unchecked;
        case 'checking':
          return checking;
        case 'not_yet':
          return notYet;
        case 'page_one':
          return [
            t(
              'seo_three_google_yes',
              'Yes, on page 1 for {{number}} searches',
              {
                count: verdict.top10,
                number: figure(verdict.top10),
              }
            ),
            'good',
          ];
        case 'page':
          return [
            t('seo_three_google_page', 'Only on page {{page}}', {
              page: verdict.page,
            }),
            'middle',
          ];
        case 'beyond':
          return [
            t('seo_three_google_beyond', 'Not on the first 2 pages'),
            'middle',
          ];
        case 'shown':
          return [
            t('seo_three_google_shown', 'Shown for {{number}} searches', {
              count: verdict.searches,
              number: figure(verdict.searches),
            }),
            'neutral',
          ];
      }
    },
    site: (verdict: SeoVerdicts['site']): Said => {
      switch (verdict.kind) {
        case 'unchecked':
          return unchecked;
        case 'checking':
          return checking;
        case 'partial':
          return [t('seo_three_site_partial', 'Not fully checked'), 'middle'];
        case 'yes':
          return [
            t('seo_three_site_yes', 'Yes, {{score}} of 100', {
              score: verdict.score,
            }),
            'good',
          ];
        case 'mostly':
          return [
            t('seo_three_site_mostly', 'Mostly, {{score}} of 100', {
              score: verdict.score,
            }),
            'middle',
          ];
        case 'no':
          return [
            t('seo_three_site_no', 'No, {{score}} of 100', {
              score: verdict.score,
            }),
            'bad',
          ];
      }
    },
  };
};

// the numbers behind each answer, in one or two sentences
const useSentences = () => {
  const t = useT();
  // numbers older than a week say when they are from
  const from = (date: string) =>
    Date.now() - Date.parse(date) > WEEK
      ? t('seo_three_from', 'From {{date}}.', {
          date: seoDate(date),
          interpolation: plain,
        })
      : '';

  return {
    ai: (verdict: SeoVerdicts['ai']) => {
      if (verdict.kind === 'unchecked') {
        return [
          t(
            'seo_three_ai_none',
            'We have not asked AI about your website yet.'
          ),
        ];
      }
      if (verdict.kind === 'checking') {
        return [
          t(
            'seo_three_ai_checking',
            'We are asking AI your questions. This can take a few minutes.'
          ),
        ];
      }
      const { brand, named, answered, questions, rival, date } = verdict;
      return [
        t(
          'seo_three_ai_asked',
          'We asked {{count}} questions your buyers ask.',
          { count: questions }
        ),
        rival
          ? t(
              'seo_three_ai_rival',
              'AI named {{rival}} in {{count}} answers and {{brand}} in {{named}}.',
              {
                rival: rival.name,
                count: rival.count,
                brand,
                named,
                interpolation: plain,
              }
            )
          : t(
              'seo_three_ai_alone',
              'AI named {{brand}} in {{named}} of {{count}} answers.',
              { brand, named, count: answered, interpolation: plain }
            ),
        from(date),
      ];
    },
    google: (verdict: SeoVerdicts['google']) => {
      if (verdict.kind === 'unchecked') {
        return [
          t(
            'seo_three_google_none',
            'We have not loaded your Google numbers yet.'
          ),
        ];
      }
      if (verdict.kind === 'checking') {
        return [
          t(
            'seo_three_google_checking',
            'We are loading your Google numbers. This can take up to a minute.'
          ),
        ];
      }
      const values = {
        country: marketLabel(verdict.market),
        count: verdict.searches,
        number: figure(verdict.searches),
        interpolation: plain,
      };
      const shownFor = () => {
        switch (verdict.kind) {
          case 'not_yet':
            return t(
              'seo_three_google_nothing',
              'Google, {{country}}: we found no search that shows your website.',
              values
            );
          case 'page_one':
            return t(
              'seo_three_google_first',
              'Google, {{country}}: you show up for {{number}} searches, {{top10}} of them on page 1.',
              { ...values, top10: figure(verdict.top10) }
            );
          case 'page':
            return t(
              'seo_three_google_lower',
              'Google, {{country}}: you show up for {{number}} searches, none on page 1.',
              values
            );
          case 'beyond':
            return t(
              'seo_three_google_far',
              'Google, {{country}}: you show up for {{number}} searches, none on the first 2 pages.',
              values
            );
          case 'shown':
            return t(
              'seo_three_google_unplaced',
              'Google, {{country}}: you show up for {{number}} searches. How far down is not known.',
              values
            );
        }
      };
      const closest = verdict.kind === 'page' ? verdict.closest : null;
      return [
        shownFor(),
        closest
          ? closest.volume
            ? t(
                'seo_three_google_closest',
                'The closest is "{{keyword}}" at position {{position}}, with {{number}} searches a month.',
                {
                  keyword: closest.keyword,
                  position: closest.position,
                  count: closest.volume,
                  number: figure(closest.volume),
                  interpolation: plain,
                }
              )
            : t(
                'seo_three_google_closest_unsized',
                'The closest is "{{keyword}}" at position {{position}}.',
                {
                  keyword: closest.keyword,
                  position: closest.position,
                  interpolation: plain,
                }
              )
          : '',
        from(verdict.date),
      ];
    },
    site: (verdict: SeoVerdicts['site']) => {
      if (verdict.kind === 'unchecked') {
        return [
          t('seo_three_site_none', 'We have not checked your website yet.'),
        ];
      }
      if (verdict.kind === 'checking') {
        return [
          t(
            'seo_three_site_checking',
            'We are reading your pages. This can take a few minutes.'
          ),
        ];
      }
      if (verdict.kind === 'partial') {
        return [
          verdict.pages
            ? t(
                'seo_three_site_cut',
                'The last check could not read your whole website, so we cannot say it is healthy. Pages read: {{count}}.',
                { count: verdict.pages }
              )
            : t(
                'seo_three_site_unread',
                'The last check could not read your website.'
              ),
          from(verdict.date),
        ];
      }
      const { total, problem, warning } = verdict.pages;
      return [
        problem || warning
          ? t(
              'seo_three_site_read',
              'We read {{count}} pages. Pages with a problem: {{problem}}. Pages with something smaller to fix: {{warning}}.',
              { count: total, problem, warning }
            )
          : t(
              'seo_three_site_clean',
              'We read {{count}} pages. No page has anything to fix.',
              { count: total }
            ),
        from(verdict.date),
      ];
    },
  };
};

const Answer: FC<{
  question: string;
  said: Said;
  children: ReactNode;
}> = ({ question, said: [answer, tone], children }) => {
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <section
      aria-label={question}
      className="min-w-0 bg-white border border-post0-line rounded-[16px]"
    >
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-label={`${question} ${answer}`}
          onClick={() => setOpen(!open)}
          className="w-full flex items-center gap-[12px] p-[18px] rounded-[16px] text-start outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
        >
          <span className="flex-1 min-w-0 flex flex-col gap-[6px] [overflow-wrap:anywhere]">
            <span className="text-[14px] text-post0-muted">{question}</span>
            <span
              className={clsx(
                'text-[22px] leading-[1.25] font-[700]',
                TONES[tone]
              )}
            >
              {answer}
            </span>
          </span>
          <Chevron className={clsx(open && 'rotate-180')} />
        </button>
      </h2>
      {open && (
        <div
          id={id}
          className="flex flex-col gap-[12px] px-[18px] pb-[18px] [overflow-wrap:anywhere]"
        >
          {children}
        </div>
      )}
    </section>
  );
};

// the three questions, each with its answer and, opened, the one next step
export const SeoAnswers: FC<{
  plan: SeoPlan;
  run: SeoFirstRun | null;
  onChanged: () => unknown;
  onShowWebsite: () => void;
}> = ({ plan, run, onChanged, onShowWebsite }) => {
  const t = useT();
  const short = useShortAnswers();
  const sentences = useSentences();
  const { verdicts, done } = plan;
  const steps = answerSteps(plan, run?.waiting);
  const questions = {
    ai: t('seo_form_title', 'Does AI recommend you?'),
    google: t('seo_three_google', 'Does Google show you?'),
    site: t('seo_three_site', 'Is your website healthy?'),
  };
  const tools = {
    ai: ['/seo?tab=ai', t('seo_overview_ai_open', 'Open AI search')],
    google: [
      '/seo?tab=ranks',
      t('seo_overview_ranks_open', 'Open Google rank'),
    ],
    site: ['/seo?tab=site', t('seo_overview_audit_open', 'Open Site check')],
  };
  const working = {
    site: t('seo_first_step_site', 'Checking your website'),
    setup: t('seo_first_step_setup', 'Reading your website'),
    ai: t('seo_first_step_ai', 'Asking AI your questions'),
    google: t('seo_first_step_google', 'Loading your Google numbers'),
  };
  const dates = QUESTIONS.flatMap((question) => {
    const verdict = verdicts[question];
    return 'date' in verdict ? [verdict.date] : [];
  }).sort();
  const newest = dates[dates.length - 1];
  // only why a question has no answer: a load that found nothing is one
  const skipped = (
    Object.entries(run?.skipped ?? {}) as [SeoQuestion, string][]
  ).filter(([question]) => verdicts[question].kind === 'unchecked');
  // a question whose check is about to start says so, when it has nothing older
  const starting = (question: SeoQuestion) =>
    !!run?.waiting.includes(question) &&
    verdicts[question].kind === 'unchecked';
  const ai: SeoVerdicts['ai'] = starting('ai')
    ? { kind: 'checking', checkId: '' }
    : verdicts.ai;
  const google: SeoVerdicts['google'] = starting('google')
    ? { kind: 'checking' }
    : verdicts.google;
  const site: SeoVerdicts['site'] = starting('site')
    ? { kind: 'checking' }
    : verdicts.site;
  const answers = {
    ai: [short.ai(ai), sentences.ai(ai), ai.kind],
    google: [short.google(google), sentences.google(google), google.kind],
    site: [short.site(site), sentences.site(site), site.kind],
  } as const;

  const checked = () => {
    const values = { domain: verdicts.domain!, interpolation: plain };
    if (!newest) {
      return verdicts.domain;
    }
    return new Date(newest).toDateString() === new Date().toDateString()
      ? t('seo_three_checked_today', '{{domain}} · Checked today', values)
      : t('seo_three_checked', '{{domain}} · Checked {{date}}', {
          ...values,
          date: seoDate(newest),
        });
  };

  return (
    <div className="flex flex-col gap-[14px]">
      {!!verdicts.domain && (
        <p className="text-[13px] text-post0-muted [overflow-wrap:anywhere]">
          {checked()}
        </p>
      )}
      {!!run?.step && <Working key={run.step} steps={[working[run.step]]} />}
      <p className="text-[15px] text-post0-muted">
        {t('seo_three_hint', 'Tap an answer to see what to do.')}
      </p>
      {!!skipped.length && (
        <div
          role="status"
          className="flex flex-col gap-[6px] text-[13px] leading-[1.45] text-post0-muted"
        >
          {skipped.map(([question, why]) => (
            <p key={question}>
              <span className="font-[600] text-post0-ink">
                {questions[question]}
              </span>{' '}
              {why}
            </p>
          ))}
        </div>
      )}
      {QUESTIONS.map((question) => {
        const [said, text, kind] = answers[question];
        const [href, open] = tools[question];
        return (
          <Answer key={question} question={questions[question]} said={said}>
            <p className="text-[14px] leading-[1.5]">
              {text.filter(Boolean).join(' ')}
            </p>
            {kind !== 'checking' && (
              <SeoPlanStep
                item={steps[question]}
                results={done}
                more={
                  <div className="flex">
                    <RowLink href={href}>{open}</RowLink>
                  </div>
                }
                onChanged={onChanged}
                onShowWebsite={onShowWebsite}
              />
            )}
          </Answer>
        );
      })}
    </div>
  );
};
