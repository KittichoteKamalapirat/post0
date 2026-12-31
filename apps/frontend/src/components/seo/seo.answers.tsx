'use client';

import { FC, ReactNode, useEffect, useId, useRef, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Chevron } from '@post0/frontend/components/design/result';
import { Working } from '@post0/frontend/components/design/working';
import { RowLink } from '@post0/frontend/components/seo/seo.insights';
import { RowButton } from '@post0/frontend/components/design/primitives';
import {
  marketLabel,
  seoDate,
} from '@post0/frontend/components/seo/seo.lookups';
import { plain } from '@post0/frontend/components/seo/seo.weekly';
import {
  figure,
  SeoPlanStep,
  ShowWebsite,
} from '@post0/frontend/components/seo/seo.plan';
import {
  SeoFirstRun,
  SeoQuestion,
} from '@post0/frontend/components/seo/seo.first';
import {
  SEO_RANK_DEPTH,
  SeoMissedTry,
  SeoPlan,
  SeoVerdicts,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

const QUESTIONS: SeoQuestion[] = ['ai', 'google', 'site'];
// answers that hold no result, so that asking again is still to come
export const UNANSWERED = ['unchecked', 'stale', 'failed', 'unanswered'];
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

// the step of each answer, none while the answer is still out
export const answerSteps = (
  { steps, verdicts }: SeoPlan,
  waiting: SeoQuestion[] = []
) => {
  const stepOf = (question: SeoQuestion) =>
    waiting.includes(question) || verdicts[question].kind === 'checking'
      ? undefined
      : steps[question];

  return { ai: stepOf('ai'), google: stepOf('google'), site: stepOf('site') };
};

// ten results to a page of Google
const pageOf = (position: number) => Math.ceil(position / 10);

// the short coloured answer to each question
const useShortAnswers = () => {
  const t = useT();
  const unchecked: Said = [
    t('seo_plan_not_checked', 'Not checked yet'),
    'unknown',
  ];
  const checking: Said = [t('seo_three_checking', 'Still checking'), 'unknown'];
  const stale: Said = [t('seo_three_stale', 'Out of date'), 'unknown'];
  const failed: Said = [
    t('seo_three_failed', 'The last try failed'),
    'unknown',
  ];
  const notYet: Said = [t('seo_three_not_yet', 'Not yet'), 'bad'];

  return {
    checking,
    ai: (verdict: SeoVerdicts['ai']): Said => {
      switch (verdict.kind) {
        case 'unchecked':
          return unchecked;
        case 'stale':
          return stale;
        case 'failed':
          return failed;
        case 'unanswered':
          return [
            t('seo_three_ai_unanswered', 'No answer came back'),
            'unknown',
          ];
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
        case 'stale':
          return stale;
        case 'failed':
          return failed;
        case 'checking':
          return checking;
        case 'tracked':
          if (verdict.top10) {
            return [
              t(
                'seo_three_google_yes_tracked',
                'Yes, on page 1 for {{number}} of {{count}} searches',
                { count: verdict.checked, number: figure(verdict.top10) }
              ),
              'good',
            ];
          }
          return verdict.best
            ? [
                t('seo_three_google_page', 'Only on page {{page}}', {
                  page: pageOf(verdict.best.position),
                }),
                'middle',
              ]
            : notYet;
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
        case 'stale':
          return stale;
        case 'failed':
          return failed;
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
        case 'weak':
          return [
            t('seo_three_site_weak', 'Not quite, {{score}} of 100', {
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
        case 'hidden':
          return [
            t('seo_three_site_hidden', 'No, hidden from Google'),
            'bad',
          ];
      }
    },
  };
};

// the numbers behind each answer, in one or two sentences
export const useSentences = () => {
  const t = useT();
  const said = (date: string) => ({
    date: seoDate(date),
    interpolation: plain,
  });
  // why a try gave nothing is said by what tried it
  const failed = (text: string, reason: string | null) =>
    [text, reason].filter(Boolean).join(' ');
  // a newer try than the answer, that did not work or did not read it all
  const missed = ({ missed }: { missed?: SeoMissedTry }) => {
    if (!missed) {
      return '';
    }
    return missed.kind === 'partial'
      ? t(
          'seo_three_missed_partial',
          'A newer check on {{date}} was cut short.',
          said(missed.date)
        )
      : failed(
          t(
            'seo_three_missed',
            'A newer try on {{date}} did not work.',
            said(missed.date)
          ),
          missed.reason
        );
  };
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
      if (verdict.kind === 'stale') {
        return [
          t(
            'seo_three_ai_stale',
            'We last asked AI on {{date}}. That is too long ago to answer from.',
            said(verdict.date)
          ),
        ];
      }
      if (verdict.kind === 'failed') {
        return [
          t(
            'seo_three_ai_failed',
            'We asked AI on {{date}}, but no assistant could answer. You were not charged.',
            said(verdict.date)
          ),
        ];
      }
      if (verdict.kind === 'unanswered') {
        return [
          t(
            'seo_three_ai_silent',
            'We asked AI on {{date}}, but no assistant gave an answer.',
            said(verdict.date)
          ),
        ];
      }
      const { brand, named, answered, questions, rival } = verdict;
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
        missed(verdict),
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
      if (verdict.kind === 'stale') {
        return [
          t(
            'seo_three_google_stale',
            'Your Google numbers are from {{date}}. That is too long ago to answer from.',
            said(verdict.date)
          ),
        ];
      }
      if (verdict.kind === 'failed') {
        return [
          failed(
            t(
              'seo_three_google_failed',
              'We could not load your Google numbers on {{date}}.',
              said(verdict.date)
            ),
            verdict.reason
          ),
        ];
      }
      if (verdict.kind === 'tracked') {
        const { weekly, checked, top10, best } = verdict;
        const about = {
          country: marketLabel(verdict.market),
          count: checked,
          interpolation: plain,
        };
        const found = () => {
          // the one search checked is not "1 of them"
          if (checked === 1 && top10) {
            return t(
              'seo_three_google_tracked_it',
              'You are on page 1 for it.'
            );
          }
          if (checked === 1 && !best) {
            return t(
              'seo_three_google_tracked_it_none',
              'We did not find your website for it. We looked at the first {{count}} results.',
              { count: SEO_RANK_DEPTH }
            );
          }
          if (top10) {
            return t(
              'seo_three_google_tracked_first',
              'You are on page 1 for {{count}} of them.',
              { count: top10 }
            );
          }
          return best
            ? t(
                'seo_three_google_closest_unsized',
                'The closest is "{{keyword}}" at position {{position}}.',
                { ...best, interpolation: plain }
              )
            : t(
                'seo_three_google_tracked_none',
                'We did not find your website for any of them. We looked at the first {{count}} results.',
                { count: SEO_RANK_DEPTH }
              );
        };
        return [
          weekly
            ? t(
                'seo_three_google_tracked',
                'Google, {{country}}: we looked at the {{count}} searches you track.',
                about
              )
            : t(
                'seo_three_google_by_hand',
                'Google, {{country}}: we looked at the {{count}} searches you checked.',
                about
              ),
          found(),
          missed(verdict),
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
            return verdict.top10 >= verdict.searches
              ? t(
                  'seo_three_google_all_first',
                  'Google, {{country}}: you show up for {{number}} searches, all of them on page 1.',
                  values
                )
              : t(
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
        missed(verdict),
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
      if (verdict.kind === 'stale') {
        return [
          t(
            'seo_three_site_stale',
            'We last checked your website on {{date}}. That is too long ago to answer from.',
            said(verdict.date)
          ),
        ];
      }
      if (verdict.kind === 'failed') {
        return [
          failed(
            t(
              'seo_three_site_failed',
              'We could not check your website on {{date}}.',
              said(verdict.date)
            ),
            verdict.reason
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
          missed(verdict),
        ];
      }
      const { total, problem, warning } = verdict.pages;
      const found = () => {
        if (problem || warning) {
          return t(
            'seo_three_site_found',
            'Pages with a problem: {{problem}}. Pages with something smaller to fix: {{warning}}.',
            { problem, warning }
          );
        }
        return verdict.wholeSite
          ? t(
              'seo_three_site_whole',
              'No single page has anything to fix, but the website as a whole does.'
            )
          : t('seo_three_site_no_page', 'No page has anything to fix.');
      };
      return [
        verdict.limited
          ? t(
              'seo_three_site_limit',
              'We read {{count}} pages, the most one check reads.',
              { count: total }
            )
          : t('seo_three_site_pages', 'We read {{count}} pages.', {
              count: total,
            }),
        verdict.kind === 'hidden'
          ? t(
              'seo_three_site_noindex',
              'Every page we read asks Google to leave it out.'
            )
          : '',
        found(),
        missed(verdict),
      ];
    },
  };
};

const Answer: FC<{
  question: string;
  said: Said;
  // what the answer holds for, read without opening it
  note?: string;
  children: ReactNode;
}> = ({ question, said: [answer, tone], note, children }) => {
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
          aria-label={
            note ? `${question} ${answer}. ${note}` : `${question} ${answer}`
          }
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
            {!!note && (
              <span className="text-[13px] text-post0-muted">{note}</span>
            )}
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
  onShowWebsite: ShowWebsite;
  // given once a running check is no longer asked about
  onCheckAgain?: () => unknown;
}> = ({ plan, run, onChanged, onShowWebsite, onCheckAgain }) => {
  const t = useT();
  const short = useShortAnswers();
  const sentences = useSentences();
  const { verdicts, done } = plan;
  const steps = answerSteps(plan, run?.waiting);
  // the button that started a first check left with its screen, so the keyboard
  // comes here
  const answered = useRef<HTMLDivElement>(null);
  const began = run?.step === 'site';
  useEffect(() => {
    if (began) {
      answered.current?.focus({ preventScroll: true });
    }
  }, [began]);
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
    return 'date' in verdict && verdict.kind !== 'failed' ? [verdict.date] : [];
  }).sort();
  const newest = dates[dates.length - 1];
  // only why a question has no answer: a load that found nothing is one
  const skipped = (
    Object.entries(run?.skipped ?? {}) as [SeoQuestion, string][]
  ).filter(([question]) => verdicts[question].kind === 'unchecked');
  // a question whose check is about to start says so, when it has no result
  const starting = (question: SeoQuestion) =>
    !!run?.waiting.includes(question) &&
    UNANSWERED.includes(verdicts[question].kind);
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

  const dayOf = (date: string) => new Date(date).toDateString();
  // when an answer is from, where the line above the cards does not say it
  const when = (verdict: SeoVerdicts[SeoQuestion]) => {
    if (!('date' in verdict)) {
      return '';
    }
    const values = { date: seoDate(verdict.date), interpolation: plain };
    if (verdict.kind === 'failed' || verdict.kind === 'unanswered') {
      return t('seo_three_tried', 'Last tried {{date}}', values);
    }
    if (verdict.kind === 'stale') {
      return t('seo_three_last_checked', 'Last checked {{date}}', values);
    }
    // a newer try that gave nothing is not what the answer is from
    return verdict.missed || dayOf(verdict.date) !== dayOf(newest!)
      ? t('seo_three_date', 'Checked {{date}}', values)
      : '';
  };
  // and Google is looked at in one country, which its answer holds for
  const note = (...said: string[]) => said.filter(Boolean).join(' · ');
  const notes: Record<SeoQuestion, string> = {
    ai: when(ai),
    google: note(
      'market' in google ? marketLabel(google.market) : '',
      when(google)
    ),
    site: when(site),
  };

  const checked = () => {
    const values = { domain: verdicts.domain!, interpolation: plain };
    if (!newest) {
      return verdicts.domain;
    }
    return dayOf(newest) === new Date().toDateString()
      ? t('seo_three_checked_today', '{{domain}} · Checked today', values)
      : t('seo_three_checked', '{{domain}} · Checked {{date}}', {
          ...values,
          date: seoDate(newest),
        });
  };

  return (
    <div
      ref={answered}
      role="group"
      tabIndex={-1}
      aria-label={t('seo_three_answers', 'Your answers')}
      className="flex flex-col gap-[14px] rounded-[16px] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
    >
      {!!verdicts.domain && (
        <p className="text-[13px] text-post0-muted [overflow-wrap:anywhere]">
          {checked()}
        </p>
      )}
      {!!run?.step && <Working key={run.step} steps={[working[run.step]]} />}
      {!!onCheckAgain && (
        <div className="flex flex-wrap items-center gap-[10px]">
          <p role="status" className="text-[13px] text-post0-muted">
            {t('seo_three_slow', 'This is taking longer than usual.')}
          </p>
          <RowButton onClick={() => void onCheckAgain()}>
            {t('seo_three_again', 'Check again')}
          </RowButton>
        </div>
      )}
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
          <Answer
            key={question}
            question={questions[question]}
            said={said}
            note={notes[question]}
          >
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
