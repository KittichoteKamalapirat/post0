'use client';

import { FC, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import { ChannelAvatar } from '@post0/frontend/components/ui/channel.avatar.component';
import { useGradeAccount } from '@post0/frontend/components/tools/use.tools';
import type {
  AccountGrade,
  Grade,
  GradeChannel,
} from '@post0/frontend/components/tools/tools.types';

type Subject = AccountGrade['subjects'][number];

// What each subject is called, and the one thing to try when its grade is low
const useSubjects = () => {
  const t = useT();
  return {
    likes: {
      name: t('grade_likes', 'People like it'),
      unit: t('grade_likes_unit', 'Likes'),
      tip: t(
        'grade_likes_tip',
        'Try this: show the result in the first two seconds, then explain it.'
      ),
    },
    comments: {
      name: t('grade_comments', 'People answer'),
      unit: t('grade_comments_unit', 'Comments'),
      tip: t(
        'grade_comments_tip',
        'Try this: end with one question that takes a word to answer.'
      ),
    },
    shares: {
      name: t('grade_shares', 'People send it on'),
      unit: t('grade_shares_unit', 'Shares'),
      tip: t(
        'grade_shares_tip',
        'Try this: make a video for one kind of person, so viewers send it to that person.'
      ),
    },
  } satisfies Record<Subject['key'], unknown>;
};

const GradeLetter: FC<{ grade: Grade; className?: string }> = ({
  grade,
  className,
}) => (
  <span
    aria-hidden="true"
    className={clsx(
      'shrink-0 flex items-center justify-center font-[700] bg-post0-fill text-post0-ink',
      className
    )}
  >
    {grade}
  </span>
);

export const GradeAccount: FC<{
  channels: GradeChannel[];
  platforms: string[];
}> = ({ channels, platforms }) => {
  const t = useT();
  const toaster = useToaster();
  const gradeAccount = useGradeAccount();
  const subjects = useSubjects();
  const [picked, setPicked] = useState<string>();
  const [working, setWorking] = useState(false);
  // the grade keeps its channel, the list can change under it
  const [result, setResult] = useState<
    (AccountGrade & { channel: GradeChannel }) | null
  >(null);
  // the result takes the place of the form, a screen reader is taken to it
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    resultRef.current?.focus();
  }, [result]);

  const channel = channels.find(({ id }) => id === picked) ?? channels[0];

  const run = async () => {
    setWorking(true);
    const { data, error } = await gradeAccount(channel.id);
    setWorking(false);
    if (!data) {
      toaster.show(
        error || t('grade_failed', 'Could not grade this channel. Try again.'),
        'warning'
      );
      return;
    }
    setResult({ ...data, channel });
  };

  const heading = (
    <>
      <h2 className="mb-[8px] text-center text-[32px] leading-[1.15] font-[700] tracking-[-0.03em] mobile:text-[26px]">
        {t('grade_title', 'Get a report card for your channel')}
      </h2>
      <p className="mb-[20px] text-center text-[15px] text-post0-muted">
        {t(
          'grade_subtitle',
          'A grade from A to F, from what viewers did with your recent posts.'
        )}
      </p>
    </>
  );

  const how = (
    <p className="text-[13px] leading-[1.45] text-post0-muted">
      {t(
        'grade_how',
        'How the grade is worked out: Post0 takes the views, likes, comments and shares of your recent posts, as the platform reports them, and counts how many viewers in a hundred liked, commented and shared. An A needs 5 likes, 0.5 comments and 1 share for every 100 views. The steps are Post0 rules of thumb, not numbers from the platform. No AI is used and your numbers stay in Post0.'
      )}
    </p>
  );

  if (!channels.length) {
    return (
      <div>
        {heading}
        <div className="max-w-[760px] mx-auto flex flex-col items-center gap-[14px] p-[24px] rounded-[18px] bg-white border border-post0-line text-center">
          <p className="text-[15px] text-post0-muted">
            {t(
              'grade_no_channels',
              'Connect a channel first. Grades work for these for now: {{platforms}}.',
              { platforms: platforms.join(', ') }
            )}
          </p>
          <Link
            href="/channels"
            className={`${pillPrimaryClassName} inline-flex h-[44px] px-[20px] text-[14px]`}
          >
            {t('grade_connect', 'Connect a channel')}
          </Link>
        </div>
      </div>
    );
  }

  if (result) {
    return (
      <div
        ref={resultRef}
        tabIndex={-1}
        className="max-w-[760px] mx-auto flex flex-col gap-[16px] outline-none"
      >
        <div className="flex items-center gap-[16px] p-[20px] rounded-[18px] bg-white border border-post0-line">
          {result.grade ? (
            <>
              <GradeLetter
                grade={result.grade}
                className="w-[96px] h-[96px] rounded-[20px] text-[56px]"
              />
              <span className="sr-only">
                {t('grade_label', 'Grade {{grade}}', { grade: result.grade })}
              </span>
            </>
          ) : null}
          <div className="min-w-0">
            <h2 className="text-[22px] leading-[1.2] font-[700] [overflow-wrap:anywhere]">
              {result.channel.name}
            </h2>
            <p className="mt-[4px] text-[14px] leading-[1.4] text-post0-muted">
              {result.grade
                ? t(
                    'grade_views',
                    'From {{views}} views of your recent posts',
                    { views: result.views.toLocaleString() }
                  )
                : t(
                    'grade_too_few',
                    'Not enough views to grade yet. Post0 needs 100 views on your recent posts, and it found {{views}}.',
                    { views: result.views.toLocaleString() }
                  )}
            </p>
          </div>
        </div>
        {result.subjects.length ? (
          <ul className="flex flex-col gap-[10px]">
            {result.subjects.map(({ key, grade, per100 }) => (
              <li
                key={key}
                className="flex items-start gap-[14px] p-[14px] rounded-[16px] bg-white border border-post0-line"
              >
                <GradeLetter
                  grade={grade}
                  className="w-[44px] h-[44px] rounded-[12px] text-[22px]"
                />
                <div className="min-w-0">
                  <p className="text-[16px] font-[600]">
                    {subjects[key].name}
                    <span className="sr-only">
                      {': '}
                      {t('grade_label', 'Grade {{grade}}', { grade })}
                    </span>
                  </p>
                  <p className="text-[14px] leading-[1.4] text-post0-muted">
                    {t(
                      'grade_per100',
                      '{{unit}} for every 100 views: {{count}}',
                      { count: per100, unit: subjects[key].unit }
                    )}
                  </p>
                  {grade === 'A' || grade === 'B' ? null : (
                    <p className="mt-[4px] text-[14px] leading-[1.4]">
                      {subjects[key].tip}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {how}
        <div>
          <button
            type="button"
            onClick={() => setResult(null)}
            className={`${pillOutlineClassName} inline-flex h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('grade_another', 'Grade another channel')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (channel && !working) {
          void run();
        }
      }}
    >
      {heading}
      <div className="max-w-[760px] mx-auto flex flex-col gap-[16px]">
        <fieldset className="p-[16px] rounded-[18px] bg-white border border-post0-line">
          <legend className="sr-only">
            {t('grade_pick', 'Pick a channel')}
          </legend>
          <div className="flex flex-wrap gap-[14px]">
            {channels.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={option.id === channel?.id}
                aria-label={`${option.name} (${option.identifier})`}
                title={option.name}
                onClick={() => setPicked(option.id)}
                className="rounded-full p-[4px]"
              >
                <ChannelAvatar
                  integration={{ ...option, picture: option.picture || '' }}
                  on={option.id === channel?.id}
                />
              </button>
            ))}
          </div>
          <p className="mt-[10px] text-[15px] font-[600] [overflow-wrap:anywhere]">
            {channel?.name}
          </p>
        </fieldset>
        <div className="flex flex-wrap items-center gap-[8px]">
          <button
            type="submit"
            disabled={!channel || working}
            className={`${pillPrimaryClassName} inline-flex ms-auto h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {working
              ? t('grade_working', 'Reading your numbers')
              : t('grade_run', 'Grade my channel')}
          </button>
        </div>
        {how}
      </div>
    </form>
  );
};
