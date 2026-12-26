'use client';

import { FC, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import { HookTest } from '@post0/frontend/components/tools/hook.score';
import { FormatBreakdown } from '@post0/frontend/components/tools/format.breakdown';
import { useCreatorTools } from '@post0/frontend/components/tools/use.tools';

const TOOLS = ['hookTest', 'format'] as const;
type Tool = (typeof TOOLS)[number];

// The tools that do not work yet show what comes next
const useComingSoon = () => {
  const t = useT();
  return [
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
  const [tool, setTool] = useState<Tool>('hookTest');
  const names: Record<Tool, string> = {
    hookTest: t('tools_hook', 'Hook test'),
    format: t('tools_format', 'Steal this format'),
  };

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
      <div
        role="group"
        aria-label={t('tools', 'Tools')}
        className="flex flex-wrap justify-center gap-[8px]"
      >
        {TOOLS.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={tool === name}
            onClick={() => setTool(name)}
            className={clsx(
              tool === name ? pillPrimaryClassName : pillOutlineClassName,
              'inline-flex h-[44px] px-[18px] text-[14px]'
            )}
          >
            {names[name]}
          </button>
        ))}
      </div>
      {/* both stay on the page, so a switch keeps what was typed and answered */}
      <div hidden={tool !== 'hookTest'}>
        <HookTest
          tries={data.hookTest}
          onTested={(hookTest) =>
            void mutate((now) => now && { ...now, hookTest }, {
              revalidate: false,
            })
          }
          onRefused={() => void mutate()}
        />
      </div>
      <div hidden={tool !== 'format'}>
        <FormatBreakdown
          tries={data.format}
          onUsed={(format) =>
            void mutate((now) => now && { ...now, format }, {
              revalidate: false,
            })
          }
          onRefused={() => void mutate()}
        />
      </div>
      <section className="w-full max-w-[760px] mx-auto">
        <h3 className="mb-[14px] text-[18px] font-[700]">
          {t('tools_more', 'More tools')}
        </h3>
        <ul className="grid grid-cols-1 gap-[12px]">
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
