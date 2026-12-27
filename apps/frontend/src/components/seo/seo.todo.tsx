'use client';

import { FC } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useVariables } from '@post0/react/helpers/variable.context';
import {
  RowButton,
  SettingsSection,
} from '@post0/frontend/components/design/primitives';
import { webUrl } from '@post0/frontend/components/inspiration/inspiration.types';
import { useActionLabel } from '@post0/frontend/components/listening/use.listeners';
import {
  RowLink,
  useQuestionActions,
} from '@post0/frontend/components/seo/seo.insights';
import { useSeoTodos } from '@post0/frontend/components/seo/use.seo';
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

// shown once there is a list, so a check without one looks as it always did
export const SeoNextSteps: FC<{ check: SeoCheck }> = ({ check }) => {
  const t = useT();
  const { data } = useSeoTodos(check.id);

  return data?.todos?.length ? (
    <SettingsSection title={t('seo_what_next', 'What to do next')}>
      <ol className="divide-y divide-post0-hair">
        {data.todos.map((todo) => (
          <li
            key={todo.id}
            className="flex items-center gap-[16px] px-[18px] py-[14px] mobile:flex-col mobile:items-start mobile:gap-[10px] mobile:px-[14px]"
          >
            <div className="flex-1 min-w-0 flex flex-col gap-[4px] [overflow-wrap:anywhere]">
              <p className="text-[15px] leading-[1.4] font-[600]">
                {todo.title}
              </p>
              {!!todo.question && (
                <p className="text-[13px] leading-[1.45]">
                  &ldquo;{todo.question}&rdquo;
                </p>
              )}
              <p className="text-[13px] leading-[1.45] text-post0-muted">
                {todo.why}
              </p>
            </div>
            <Action todo={todo} check={check} />
          </li>
        ))}
      </ol>
    </SettingsSection>
  ) : null;
};
