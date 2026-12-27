'use client';

import 'reflect-metadata';
import { FC, Fragment, useEffect, useState } from 'react';
import clsx from 'clsx';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock,
  Minus,
  TriangleAlert,
  X,
} from 'lucide-react';
import { uniq } from 'lodash';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  RowButton,
  SettingsCard,
  SettingsEmpty,
  SettingsRow,
  SettingsSection,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import {
  BigNumber,
  BigNumbers,
  Fold,
  Folds,
  foldTextClassName,
  Named,
  ResultHeadline,
  scoreBand,
} from '@post0/frontend/components/design/result';
import { CountUp } from '@post0/frontend/components/design/working';
import { webUrl } from '@post0/frontend/components/inspiration/inspiration.types';
import { SEO_ENGINES } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import {
  useSeoCheck,
  useSeoTodos,
} from '@post0/frontend/components/seo/use.seo';
import { SeoInsightSections } from '@post0/frontend/components/seo/seo.insights';
import { WeeklyStart } from '@post0/frontend/components/seo/seo.weekly';
import { SeoNextSteps } from '@post0/frontend/components/seo/seo.todo';
import { SeoAnswer, SeoCheck } from '@post0/frontend/components/seo/seo.types';

type AnswerState =
  | 'named'
  | 'not_named'
  | Exclude<SeoAnswer['status'], 'answered'>;

const STATES: Record<AnswerState, { Icon: typeof Check; className: string }> = {
  named: { Icon: Check, className: 'bg-emerald-100 text-emerald-800' },
  not_named: { Icon: X, className: 'bg-post0-fill-strong text-post0-ink' },
  no_answer: {
    Icon: Minus,
    className: 'border border-dashed border-post0-hair-strong text-post0-muted',
  },
  failed: {
    Icon: TriangleAlert,
    className: 'border border-post0-line text-post0-amber',
  },
  pending: { Icon: Clock, className: 'bg-post0-fill text-post0-muted' },
};

const stateOf = ({ status, brands }: SeoAnswer): AnswerState => {
  if (status !== 'answered') {
    return status;
  }
  return brands.find((brand) => brand.own)?.mentioned ? 'named' : 'not_named';
};

// The answer is the provider's text: it is only ever rendered as a string, and
// the bounded repeats keep a hostile one from freezing the tab
const readableAnswer = (markdown: string) =>
  markdown
    .replace(/\[([^[\]]{0,300})\]\(https?:\/\/[^)\s]{0,2000}\)/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/^#{1,6} /gm, '');

const chipClassName =
  'inline-flex items-center gap-[5px] h-[28px] px-[10px] rounded-full text-[12px] font-[600] whitespace-nowrap';

const Answer: FC<{ answer: SeoAnswer }> = ({ answer }) => {
  const t = useT();

  return (
    <div className="flex flex-col gap-[12px] rounded-[10px] bg-post0-canvas p-[14px]">
      <div className="text-[13px] font-[600]">
        {t('seo_answer_from', 'Answer from {{engine}}', {
          engine: SEO_ENGINES[answer.engine],
        })}
      </div>
      <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-[14px] leading-[1.55]">
        {readableAnswer(answer.answer || '')}
      </p>
      {answer.citations.length ? (
        <div className="flex flex-col gap-[6px]">
          <div className="text-[13px] font-[600]">
            {t('seo_sources', 'Sources')}
          </div>
          <ul className="flex flex-col gap-[6px] text-[13px] leading-[1.4]">
            {answer.citations.map((citation) => {
              const link = webUrl(citation.url);
              const title = citation.title || citation.domain;
              return (
                <li key={citation.url} className="[overflow-wrap:anywhere]">
                  {link ? (
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="underline underline-offset-2"
                    >
                      {title}
                    </a>
                  ) : (
                    title
                  )}{' '}
                  <span className="text-post0-muted">{citation.domain}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="text-[13px] text-post0-muted">
          {t('seo_no_sources', 'This answer listed no sources.')}
        </p>
      )}
    </div>
  );
};

const Questions: FC<{ check: SeoCheck }> = ({ check }) => {
  const t = useT();
  const [openId, setOpenId] = useState<string | null>(null);
  const engines = check.summary.engines.map((p) => p.engine);
  const labels: Record<AnswerState, string> = {
    named: t('seo_state_named', 'Named'),
    not_named: t('seo_state_not_named', 'Not named'),
    no_answer: t('seo_state_no_answer', 'No answer'),
    failed: t('seo_state_failed', 'Failed'),
    pending: t('seo_state_pending', 'Waiting'),
  };

  const chip = (answer: SeoAnswer) => {
    const state = stateOf(answer);
    const { Icon, className } = STATES[state];
    const content = (
      <>
        <Icon size={13} aria-hidden />
        {labels[state]}
      </>
    );
    if (answer.status !== 'answered') {
      return <span className={clsx(chipClassName, className)}>{content}</span>;
    }
    const open = openId === answer.id;
    return (
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${SEO_ENGINES[answer.engine]}: ${labels[state]}`}
        onClick={() => setOpenId(open ? null : answer.id)}
        className={clsx(
          chipClassName,
          className,
          'outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-post0-ink mobile:h-[36px]',
          open && 'ring-2 ring-post0-ink'
        )}
      >
        {content}
        <ChevronDown
          size={13}
          aria-hidden
          className={clsx(open && 'rotate-180')}
        />
      </button>
    );
  };

  return (
    <SettingsCard>
      <p className="px-[18px] py-[12px] text-[13px] leading-[1.45] text-post0-muted">
        {t(
          'seo_states_explained',
          'Choose a result to read the answer. "No answer" means the assistant showed no AI answer for that question. "Failed" means we could not get one, and it costs you no credits. Neither counts against your score.'
        )}
      </p>
      <table className="w-full table-fixed mobile:block">
        <thead className="mobile:hidden">
          <tr className="text-[12px] text-post0-muted">
            <th
              scope="col"
              className="w-[40%] px-[18px] py-[8px] text-start font-[600]"
            >
              {t('seo_question', 'Question')}
            </th>
            {engines.map((engine) => (
              <th
                key={engine}
                scope="col"
                className="px-[8px] py-[8px] text-start font-[600]"
              >
                {SEO_ENGINES[engine]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-post0-hair mobile:block">
          {uniq(check.answers.map((answer) => answer.question)).map(
            (question) => {
              const answers = check.answers.filter(
                (a) => a.question === question
              );
              const opened = answers.find((a) => a.id === openId);
              return (
                <Fragment key={question}>
                  <tr className="mobile:block mobile:px-[14px] mobile:py-[12px]">
                    <th
                      scope="row"
                      className="px-[18px] py-[12px] text-start align-middle text-[14px] font-[500] [overflow-wrap:anywhere] mobile:block mobile:p-0 mobile:pb-[6px]"
                    >
                      {question}
                    </th>
                    {engines.map((engine) => {
                      const answer = answers.find((a) => a.engine === engine);
                      return (
                        <td
                          key={engine}
                          className="px-[8px] py-[12px] align-middle mobile:flex mobile:items-center mobile:justify-between mobile:gap-[12px] mobile:px-0 mobile:py-[4px]"
                        >
                          <div className="hidden mobile:block text-[13px] text-post0-muted">
                            {SEO_ENGINES[engine]}
                          </div>
                          {!!answer && chip(answer)}
                        </td>
                      );
                    })}
                  </tr>
                  {!!opened && (
                    <tr className="mobile:block">
                      <td
                        colSpan={engines.length + 1}
                        className="px-[18px] py-[12px] mobile:block mobile:px-[14px]"
                      >
                        <Answer answer={opened} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            }
          )}
        </tbody>
      </table>
    </SettingsCard>
  );
};

const Progress: FC<{ answers: SeoAnswer[] }> = ({ answers }) => {
  const t = useT();
  const done = answers.filter((a) => a.status !== 'pending').length;
  const label = t('seo_progress', '{{done}} of {{total}} answers in', {
    done,
    total: answers.length,
  });

  return (
    <div className="flex flex-col gap-[10px] bg-white border border-post0-line rounded-[12px] p-[18px]">
      <div className="text-[20px] font-[700]" role="status">
        {label}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={answers.length}
        aria-valuenow={done}
        className="h-[8px] rounded-full bg-post0-fill-strong overflow-hidden"
      >
        <div
          className="h-full bg-post0-ink transition-all"
          style={{ width: `${(done / answers.length) * 100}%` }}
        />
      </div>
      <p className="text-[13px] text-post0-muted">
        {t(
          'seo_progress_hint',
          'This page updates by itself. It can take a few minutes, and you can leave and come back.'
        )}
      </p>
    </div>
  );
};

export const useNamedIn = () => {
  const t = useT();
  return (named: number, count: number) =>
    count
      ? t('seo_score', 'Named in {{named}} of {{count}} answers', {
          named,
          count,
        })
      : t('seo_no_answers', 'No answers');
};

const percentOf = (count: number, all: number) =>
  Math.round((count / all) * 100);

// Who AI named: the customer, and next to them the one it named most
const Verdict: FC<{ check: SeoCheck }> = ({ check }) => {
  const t = useT();
  const { score, brands } = check.insights;
  if (!score) {
    return (
      <ResultHeadline>
        {t('seo_no_score', 'No assistant gave an answer this time')}
      </ResultHeadline>
    );
  }

  const [rival] = brands
    .filter((p) => p.kind !== 'own' && p.count > 0)
    .sort((a, b) => b.count - a.count);
  const own = score.mentioned;
  const text = !rival
    ? own
      ? t('seo_verdict_only_you', 'AI named [you], and no rival.')
      : t('seo_verdict_nobody', 'AI did not name [you], or any rival.')
    : !own
    ? t('seo_verdict_rival', 'AI did not name [you]. It named [rival] instead.')
    : own > rival.count
    ? t('seo_verdict_ahead', 'AI named [you] more often than [rival].')
    : own < rival.count
    ? t('seo_verdict_behind', 'AI named [rival] more often than [you].')
    : t('seo_verdict_same', 'AI named [you] as often as [rival].');
  const names = {
    you: { name: check.brand, className: scoreBand(score.percent).className },
    rival: { name: rival?.name || '', className: 'text-post0-rival' },
  };
  const number = (percent: number) => (
    <>
      <CountUp to={percent} />
      <span className="text-[0.5em] tracking-[-0.02em]">%</span>
    </>
  );

  return (
    <div className="flex flex-col gap-[28px]">
      <ResultHeadline>
        <Named text={text} names={names} />
      </ResultHeadline>
      <BigNumbers>
        <BigNumber
          value={number(score.percent)}
          label={<Named text="[you]" names={names} />}
          className={names.you.className}
        />
        {rival && (
          <BigNumber
            value={number(percentOf(rival.count, score.answered))}
            label={<Named text="[rival]" names={names} />}
            className={names.rival.className}
          />
        )}
      </BigNumbers>
      <p className="text-center text-[15px] text-post0-muted">
        {t('seo_ai_named', 'AI named you in {{named}} of {{count}} answers', {
          named: score.mentioned,
          count: score.answered,
        })}
      </p>
    </div>
  );
};

const Value: FC<{ children: string }> = ({ children }) => (
  <div className="shrink-0 text-[14px] text-post0-muted tabular-nums">
    {children}
  </div>
);

const Assistants: FC<{ check: SeoCheck }> = ({ check }) => {
  const t = useT();
  const namedIn = useNamedIn();

  return (
    <SettingsSection title={t('seo_by_assistant', 'By assistant')}>
      {check.summary.engines.map((p) => (
        <SettingsRow key={p.engine} label={SEO_ENGINES[p.engine]}>
          <Value>{namedIn(p.named, p.answered)}</Value>
        </SettingsRow>
      ))}
    </SettingsSection>
  );
};

const Done: FC<{ check: SeoCheck }> = ({ check }) => {
  const t = useT();
  // it can take a while, so it arrives under what is read first
  const { data } = useSeoTodos(check.id);
  const todos = data?.todos ?? [];

  return (
    <>
      <Verdict check={check} />
      {todos.length > 0 && <SeoNextSteps check={check} todos={todos} />}
      <Folds>
        <WeeklyStart check={check} />
        <SeoInsightSections check={check} openGaps={!!data && !todos.length} />
        <Fold
          title={t('seo_all_answers', 'All answers')}
          aside={check.answers.length}
        >
          <div className="flex flex-col gap-[16px]">
            <Assistants check={check} />
            <Questions check={check} />
          </div>
        </Fold>
        <Fold title={t('how_this_works', 'How this works')}>
          <div className={foldTextClassName}>
            <p>
              {t(
                'seo_score_explained',
                'An answer names you when your brand is in its text.'
              )}{' '}
              {t(
                'seo_cited',
                'Your website was a source in {{count}} answers.',
                {
                  count: check.summary.overall.cited,
                }
              )}
            </p>
            <p>
              {t(
                'seo_answers_change',
                'AI can answer the same question differently each time, so look at how the numbers move over weeks.'
              )}
            </p>
          </div>
        </Fold>
      </Folds>
    </>
  );
};

export const SeoResult: FC<{
  id: string;
  onBack: () => void;
  onFinished: () => void;
}> = ({ id, onBack, onFinished }) => {
  const t = useT();
  const { data: check, error, mutate } = useSeoCheck(id);
  const status = check?.status;

  useEffect(() => {
    if (status && status !== 'running') {
      onFinished();
    }
  }, [status]);

  return (
    <div className="flex flex-col gap-[20px]">
      <div>
        <RowButton
          onClick={onBack}
          className="inline-flex items-center gap-[6px]"
        >
          <ArrowLeft size={14} aria-hidden className="rtl:rotate-180" />
          {t('seo_all_checks', 'All checks')}
        </RowButton>
      </div>
      {!check ? (
        error ? (
          <SettingsEmpty>
            <div className="flex flex-col items-center gap-[12px]">
              {error.message === '404'
                ? t('seo_check_not_found', 'We could not find this check.')
                : t('seo_check_load_failed', 'Could not load this check.')}
              {error.message !== '404' && (
                <RowButton onClick={() => mutate()}>
                  {t('seo_try_again', 'Try again')}
                </RowButton>
              )}
            </div>
          </SettingsEmpty>
        ) : (
          <div className="flex flex-col gap-[12px]" aria-busy="true">
            <Skeleton className="h-[96px] rounded-[12px]" />
            <Skeleton className="h-[200px] rounded-[12px]" />
          </div>
        )
      ) : (
        <>
          <p className="text-center text-[15px] text-post0-muted [overflow-wrap:anywhere]">
            {check.brand} · {check.domain} ·{' '}
            {new Date(check.createdAt).toLocaleDateString(undefined, {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </p>
          {check.status === 'running' && (
            <>
              {!!error && (
                <p role="alert" className="text-[13px] text-post0-accent">
                  {t(
                    'seo_refresh_failed',
                    'Could not refresh. We will keep trying.'
                  )}
                </p>
              )}
              <Progress answers={check.answers} />
              <Folds>
                <Fold
                  title={t('seo_all_answers', 'All answers')}
                  aside={check.answers.length}
                >
                  <Questions check={check} />
                </Fold>
              </Folds>
            </>
          )}
          {check.status === 'failed' && (
            <SettingsEmpty>{check.error}</SettingsEmpty>
          )}
          {check.status === 'done' && <Done check={check} />}
        </>
      )}
    </div>
  );
};
