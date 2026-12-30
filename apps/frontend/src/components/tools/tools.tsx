'use client';

import { FC, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import { ScoreVideo } from '@post0/frontend/components/tools/score.video';
import { GradeAccount } from '@post0/frontend/components/tools/grade.account';
import { FormatBreakdown } from '@post0/frontend/components/tools/format.breakdown';
import { RisingTopicsFinder } from '@post0/frontend/components/tools/rising.topics';
import { AdScorer } from '@post0/frontend/components/tools/ad.score';
import { WhatNext } from '@post0/frontend/components/tools/what.next';
import { useCreatorTools } from '@post0/frontend/components/tools/use.tools';

const TOOLS = ['hookTest', 'format', 'rising', 'ad', 'next', 'grade'] as const;
type Tool = (typeof TOOLS)[number];

export const Tools: FC = () => {
  const t = useT();
  const { data, error, mutate } = useCreatorTools();
  const [tool, setTool] = useState<Tool>('hookTest');
  const names: Record<Tool, string> = {
    hookTest: t('tools_score_video', 'Score my video'),
    format: t('tools_format', 'Steal this format'),
    rising: t('tools_rising', 'Rising topics'),
    ad: t('tools_ad', 'Score my ad'),
    next: t('tools_next', 'What to post next'),
    grade: t('tools_grade', 'Grade my account'),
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
        {TOOLS.filter((name) => name !== 'rising' || data.rising).map(
          (name) => (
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
          )
        )}
      </div>
      {/* all stay on the page, so a switch keeps what was typed and answered */}
      <div hidden={tool !== 'hookTest'}>
        <ScoreVideo
          {...data.grade}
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
      {data.rising && (
        <div hidden={tool !== 'rising'}>
          <RisingTopicsFinder
            tries={data.rising}
            onUsed={(rising) =>
              void mutate((now) => now && { ...now, rising }, {
                revalidate: false,
              })
            }
            onRefused={() => void mutate()}
          />
        </div>
      )}
      <div hidden={tool !== 'ad'}>
        <AdScorer
          tries={data.ad}
          onScored={(ad) =>
            void mutate((now) => now && { ...now, ad }, { revalidate: false })
          }
          onRefused={() => void mutate()}
        />
      </div>
      <div hidden={tool !== 'next'}>
        <WhatNext {...data.grade} onTestHook={() => setTool('hookTest')} />
      </div>
      <div hidden={tool !== 'grade'}>
        <GradeAccount {...data.grade} onPlan={() => setTool('next')} />
      </div>
    </div>
  );
};
