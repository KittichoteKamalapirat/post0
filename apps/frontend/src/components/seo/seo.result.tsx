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
  SettingsEmpty,
  SettingsRow,
  SettingsSection,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import { webUrl } from '@post0/frontend/components/inspiration/inspiration.types';
import { SEO_ENGINES } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { useSeoCheck } from '@post0/frontend/components/seo/use.seo';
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
  const own = brands.find((brand) => brand.own);
  return own?.mentioned || own?.cited ? 'named' : 'not_named';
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
    <SettingsSection title={t('seo_by_question', 'By question')}>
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
    </SettingsSection>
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

const Score: FC<{ check: SeoCheck }> = ({ check }) => {
  const t = useT();
  const namedIn = useNamedIn();
  const { answered, named, cited } = check.summary.overall;

  return (
    <div className="flex flex-col gap-[6px] bg-white border border-post0-line rounded-[12px] p-[18px]">
      <h3 className="text-[24px] leading-[1.2] font-[700] tracking-[-0.01em]">
        {answered
          ? namedIn(named, answered)
          : t('seo_no_score', 'No assistant gave an answer this time')}
      </h3>
      {!!answered && (
        <p className="text-[13px] leading-[1.45] text-post0-muted">
          {t(
            'seo_score_explained',
            'An answer names you when it mentions your brand or uses your website as a source.'
          )}{' '}
          {t('seo_cited', 'Your website was a source in {{count}} answers.', {
            count: cited,
          })}
        </p>
      )}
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

const RivalsAndSites: FC<{ check: SeoCheck }> = ({ check }) => {
  const t = useT();
  const namedIn = useNamedIn();
  const { rivals, domains, overall } = check.summary;

  return (
    <>
      {!!rivals.length && (
        <SettingsSection title={t('seo_you_and_rivals', 'You and your rivals')}>
          {[
            {
              name: t('seo_you', '{{brand}} (you)', {
                brand: check.brand,
                // React escapes it already
                interpolation: { escapeValue: false },
              }),
              named: overall.named,
            },
            ...rivals,
          ].map((rival, index) => (
            <SettingsRow key={index} label={rival.name}>
              <Value>{namedIn(rival.named, overall.answered)}</Value>
            </SettingsRow>
          ))}
        </SettingsSection>
      )}
      {!!domains.length && (
        <SettingsSection
          title={t('seo_top_sites', 'Sites the assistants used most')}
        >
          {domains.map((p) => (
            <SettingsRow key={p.domain} label={p.domain}>
              <Value>
                {t('seo_in_answers', 'in {{count}} answers', {
                  count: p.count,
                })}
              </Value>
            </SettingsRow>
          ))}
        </SettingsSection>
      )}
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

  // credits and the list of past checks change when a check ends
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
          <div className="flex flex-col gap-[2px]">
            <h2 className="text-[18px] font-[600] [overflow-wrap:anywhere]">
              {check.brand}
            </h2>
            <p className="text-[13px] text-post0-muted [overflow-wrap:anywhere]">
              {check.domain} ·{' '}
              {new Date(check.createdAt).toLocaleDateString(undefined, {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </p>
          </div>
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
              <Questions check={check} />
            </>
          )}
          {check.status === 'failed' && (
            <SettingsEmpty>{check.error}</SettingsEmpty>
          )}
          {check.status === 'done' && (
            <>
              <Score check={check} />
              <Assistants check={check} />
              <Questions check={check} />
              <RivalsAndSites check={check} />
            </>
          )}
        </>
      )}
    </div>
  );
};
