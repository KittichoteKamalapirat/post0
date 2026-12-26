'use client';

import { FC } from 'react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  pillOutlineClassName,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import { HookTest } from '@post0/frontend/components/tools/hook.score';
import { useCreatorTools } from '@post0/frontend/components/tools/use.tools';

// Only the first tool works today, the others show what comes next
const useComingSoon = () => {
  const t = useT();
  return [
    {
      name: t('tools_format', 'Steal this format'),
      note: t(
        'tools_format_note',
        'See why a video worked, and get the same shape for your idea'
      ),
    },
    {
      name: t('tools_grade', 'Grade my account'),
      note: t(
        'tools_grade_note',
        'A report card for your channel, with what to fix first'
      ),
    },
  ];
};

export const Tools: FC = () => {
  const t = useT();
  const { data, error, mutate } = useCreatorTools();
  const comingSoon = useComingSoon();

  if (!data) {
    return error ? (
      <div
        role="alert"
        className="flex-1 flex items-center justify-center gap-[12px] text-[14px] text-post0-muted"
      >
        {t('tools_load_failed', 'Could not load the tools.')}
        <button
          type="button"
          onClick={() => void mutate()}
          className={`${pillOutlineClassName} inline-flex h-[34px] px-[14px] text-[13px]`}
        >
          {t('try_again', 'Try again')}
        </button>
      </div>
    ) : (
      <div className="w-full max-w-[760px] mx-auto pt-[28px]" aria-busy="true">
        <Skeleton className="h-[220px] rounded-[18px]" />
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1010px] mx-auto flex flex-col gap-[36px] pt-[28px] mobile:pt-[8px] mobile:gap-[28px]">
      <HookTest
        tries={data.hookTest}
        onTested={(hookTest) =>
          void mutate({ hookTest }, { revalidate: false })
        }
        onRefused={() => void mutate()}
      />
      <section className="w-full max-w-[760px] mx-auto">
        <h3 className="mb-[14px] text-[18px] font-[700]">
          {t('tools_more', 'More tools')}
        </h3>
        <ul className="grid grid-cols-2 gap-[12px] mobile:grid-cols-1">
          {comingSoon.map(({ name, note }) => (
            <li
              key={name}
              className="p-[16px] rounded-[16px] border border-post0-line bg-white"
            >
              <span className="inline-block h-[24px] px-[10px] rounded-full bg-post0-fill text-post0-ink text-[12px] font-[600] leading-[24px]">
                {t('create_coming_soon', 'Coming soon')}
              </span>
              <div className="mt-[10px] text-[15px] font-[600]">{name}</div>
              <div className="mt-[2px] text-[13px] leading-[1.4] text-post0-muted">
                {note}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
