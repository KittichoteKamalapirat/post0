'use client';

import { FC, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  pillOutlineClassName,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import {
  ChannelPicker,
  ConnectChannel,
} from '@post0/frontend/components/tools/channel.picker';
import { HookTest } from '@post0/frontend/components/tools/hook.score';
import {
  HookLessons,
  HookOutcome,
} from '@post0/frontend/components/tools/hook.results';
import { useHookResults } from '@post0/frontend/components/tools/use.tools';
import type {
  GradeChannel,
  HookTries,
} from '@post0/frontend/components/tools/tools.types';

const STEPS = ['score', 'outcome', 'lessons'] as const;
type Step = (typeof STEPS)[number];

// Score a first line, see its real views 7 days later, and learn from them
export const ScoreVideo: FC<{
  tries: HookTries;
  channels: GradeChannel[];
  platforms: string[];
  onTested: (tries: HookTries) => void;
  onRefused: () => void;
}> = ({ channels, platforms, ...test }) => {
  const t = useT();
  const [step, setStep] = useState<Step>('score');
  const [picked, setPicked] = useState<string>();
  const channel = channels.find(({ id }) => id === picked) ?? channels[0];
  const { data, error, isValidating, mutate } = useHookResults(
    step === 'score' ? undefined : channel?.id
  );
  const names: Record<Step, string> = {
    score: t('hook_step_before', 'Before posting'),
    outcome: t('hook_step_after', 'After 7 days'),
    lessons: t('hook_step_learned', 'What you learned'),
  };
  const again = () => setStep('score');

  const posted = (saved: string[]) => {
    // the views of other platforms are not read here
    const found = channels.find(({ id }) => saved.includes(id));
    if (found) {
      setPicked(found.id);
      setStep('outcome');
    }
  };

  return (
    <div className="flex flex-col gap-[28px]">
      <div
        role="group"
        aria-label={t('hook_steps', 'Steps')}
        className="flex justify-center gap-[20px] sm:gap-[28px]"
      >
        {STEPS.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={step === name}
            onClick={() => setStep(name)}
            className={clsx(
              'min-h-[44px] whitespace-nowrap border-b-2 text-[14px] font-[600] sm:text-[15px]',
              step === name
                ? 'border-post0-ink text-post0-ink'
                : 'border-transparent text-post0-muted'
            )}
          >
            {names[name]}
          </button>
        ))}
      </div>
      {/* stays on the page, so a look at the results keeps the scored line */}
      <div hidden={step !== 'score'}>
        <HookTest {...test} onPosted={posted} />
      </div>
      {step !== 'score' &&
        (!channel ? (
          <ConnectChannel>
            {t(
              'hook_no_channels',
              'Connect a channel to see the real views of your posts. This works for these for now: {{platforms}}.',
              { platforms: platforms.join(', ') }
            )}
          </ConnectChannel>
        ) : (
          <div className="w-full max-w-[760px] mx-auto flex flex-col gap-[28px]">
            {channels.length > 1 && (
              <ChannelPicker
                channels={channels}
                picked={channel}
                onPick={setPicked}
              />
            )}
            {data ? (
              step === 'outcome' ? (
                <HookOutcome results={data} onAgain={again} />
              ) : (
                <HookLessons results={data} onAgain={again} />
              )
            ) : error && !isValidating ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-center gap-[12px] text-[14px] text-post0-muted"
              >
                {t(
                  'hook_results_failed',
                  'Could not read this channel. Try again later, or reconnect it.'
                )}
                <button
                  type="button"
                  onClick={() => void mutate()}
                  className={`${pillOutlineClassName} inline-flex h-[44px] px-[18px] text-[14px]`}
                >
                  {t('try_again', 'Try again')}
                </button>
              </div>
            ) : (
              <div aria-busy="true">
                <Skeleton className="h-[220px] rounded-[18px]" />
              </div>
            )}
          </div>
        ))}
    </div>
  );
};
