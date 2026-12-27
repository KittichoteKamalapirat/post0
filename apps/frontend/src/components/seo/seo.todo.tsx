'use client';

import { FC } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useVariables } from '@post0/react/helpers/variable.context';
import {
  pillPrimaryClassName,
  RowButton,
} from '@post0/frontend/components/design/primitives';
import {
  Fold,
  Folds,
  ResultCard,
  resultRowsClassName,
} from '@post0/frontend/components/design/result';
import { webUrl } from '@post0/frontend/components/inspiration/inspiration.types';
import { useActionLabel } from '@post0/frontend/components/listening/use.listeners';
import {
  RowLink,
  useQuestionActions,
} from '@post0/frontend/components/seo/seo.insights';
import { SeoCheck } from '@post0/frontend/components/seo/seo.types';
import type { SeoTodo } from '@post0/nestjs-libraries/dtos/seo/seo.dto';

// the one button of a to-do, by its kind
const Action: FC<{ todo: SeoTodo; check: SeoCheck }> = ({ todo, check }) => {
  const t = useT();
  const router = useRouter();
  const { createEnabled } = useVariables();
  const { videoAddress, write, copy } = useQuestionActions(check.brand);
  const question = todo.question || '';
  const named = useActionLabel(question);

  if (todo.kind === 'video' && createEnabled) {
    const text = t('seo_make_video', 'Make a video');
    return (
      <RowLink href={videoAddress(question)} aria-label={named(text)}>
        {text}
      </RowLink>
    );
  }
  if (todo.kind === 'video' || todo.kind === 'post') {
    const text = t('seo_write_post', 'Write a post');
    return (
      <RowButton aria-label={named(text)} onClick={() => write(question)}>
        {text}
      </RowButton>
    );
  }
  if (todo.kind === 'page') {
    const text = t('seo_copy_question', 'Copy question');
    return (
      <RowButton aria-label={named(text)} onClick={() => void copy(question)}>
        {text}
      </RowButton>
    );
  }
  if (todo.kind === 'listing' || todo.kind === 'community') {
    // the page an answer to this question used, else any page of the site
    const page =
      check.answers
        .filter((p) => p.question === todo.question)
        .flatMap((p) => p.citations)
        .find((p) => p.domain === todo.domain) ||
      check.insights.sources.find((p) => p.domain === todo.domain);
    const text = t('seo_open_site', 'Open {{site}}', {
      site: todo.domain,
      // React escapes it already
      interpolation: { escapeValue: false },
    });
    return (
      <RowLink
        href={webUrl(page?.url || null) || `https://${todo.domain}`}
        target="_blank"
        rel="noopener noreferrer nofollow"
        aria-label={todo.question ? named(text) : undefined}
      >
        {text}
      </RowLink>
    );
  }
  return (
    <RowButton onClick={() => router.push('/seo?tab=site')}>
      {t('seo_check_site', 'Check my site')}
    </RowButton>
  );
};

// the ones on show, the others are a press away
const FIRST = 3;

const TodoRow: FC<{ todo: SeoTodo; check: SeoCheck }> = ({ todo, check }) => (
  <li className="flex items-center gap-[16px] py-[16px] mobile:flex-col mobile:items-start mobile:gap-[12px]">
    <div className="flex-1 min-w-0 flex flex-col gap-[4px] [overflow-wrap:anywhere]">
      <p className="text-[17px] leading-[1.35] font-[600]">{todo.title}</p>
      {/* the reason often says the question already */}
      {!!todo.question && !todo.why.includes(todo.question) && (
        <p className="text-[15px] leading-[1.5]">
          &ldquo;{todo.question}&rdquo;
        </p>
      )}
      <p className="text-[15px] leading-[1.5] text-post0-muted">{todo.why}</p>
    </div>
    <Action todo={todo} check={check} />
  </li>
);

// one prompt for every page to write, for the AI that works on the website
const useCopyPages = (check: SeoCheck, pages: SeoTodo[]) => {
  const t = useT();
  const { copy } = useQuestionActions(check.brand);
  return () =>
    copy(
      [
        t(
          'seo_pages_prompt_start',
          'People ask AI assistants these questions, and the answers do not always name {{brand}} ({{domain}}). On our website, write one page for each question:',
          {
            brand: check.brand,
            domain: check.domain,
            interpolation: { escapeValue: false },
          }
        ),
        pages
          .map(({ question }, index) => `${index + 1}. ${question}`)
          .join('\n'),
        t(
          'seo_pages_prompt_rules',
          'Use the question as the main heading and answer it in the first two sentences. Say plainly what we do, who it is for and what it costs. Compare fairly with the other choices. Keep the text readable without JavaScript. Use only facts from this project, and ask me for any that are missing.'
        ),
      ].join('\n\n')
    );
};

export const SeoNextSteps: FC<{ check: SeoCheck; todos: SeoTodo[] }> = ({
  check,
  todos,
}) => {
  const t = useT();
  const pages = todos.filter((p) => p.kind === 'page' && p.question);
  const copyPages = useCopyPages(check, pages);
  const others = todos.slice(FIRST);

  return (
    <ResultCard title={t('seo_what_next', 'What to do next')}>
      <ol className={resultRowsClassName}>
        {todos.slice(0, FIRST).map((todo) => (
          <TodoRow key={todo.id} todo={todo} check={check} />
        ))}
      </ol>
      {pages.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => void copyPages()}
            className={`${pillPrimaryClassName} mt-[8px] flex w-full min-h-[56px] px-[20px] text-[17px]`}
          >
            {t('seo_copy_pages', 'Copy prompt for {{count}} pages', {
              count: pages.length,
            })}
          </button>
          <p className="mt-[12px] text-center text-[14px] text-post0-muted">
            {t(
              'seo_copy_pages_hint',
              'Paste it into the AI that works on your site.'
            )}
          </p>
        </>
      )}
      {others.length > 0 && (
        <div className="mt-[16px]">
          <Folds>
            <Fold
              title={t('seo_more_next', 'More to do')}
              aside={others.length}
            >
              <ol className="divide-y divide-post0-hair">
                {others.map((todo) => (
                  <TodoRow key={todo.id} todo={todo} check={check} />
                ))}
              </ol>
            </Fold>
          </Folds>
        </div>
      )}
    </ResultCard>
  );
};
