'use client';

import { FC, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import {
  BigNumber,
  BigNumbers,
  Fold,
  Folds,
  foldTextClassName,
  ResultCard,
  ResultHeadline,
  resultRowsClassName,
} from '@post0/frontend/components/design/result';
import { seen, Working } from '@post0/frontend/components/design/working';
import {
  ChannelPicker,
  ConnectChannel,
} from '@post0/frontend/components/tools/channel.picker';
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
      good: t('grade_likes_good', 'People like your posts'),
      bad: t('grade_likes_bad', 'few like them'),
      tip: t(
        'grade_likes_tip',
        'Try this: show the result in the first two seconds, then explain it.'
      ),
    },
    comments: {
      name: t('grade_comments', 'People answer'),
      unit: t('grade_comments_unit', 'Comments'),
      good: t('grade_comments_good', 'People answer your posts'),
      bad: t('grade_comments_bad', 'few answer them'),
      tip: t(
        'grade_comments_tip',
        'Try this: end with one question that takes a word to answer.'
      ),
    },
    shares: {
      name: t('grade_shares', 'People send it on'),
      unit: t('grade_shares_unit', 'Shares'),
      good: t('grade_shares_good', 'People send your posts on'),
      bad: t('grade_shares_bad', 'few send them on'),
      tip: t(
        'grade_shares_tip',
        'Try this: make a video for one kind of person, so viewers send it to that person.'
      ),
    },
  } satisfies Record<Subject['key'], unknown>;
};

const GRADE_COLORS: Record<Grade, string> = {
  A: 'text-post0-score-good',
  B: 'text-post0-score-fair',
  C: 'text-post0-score-weak',
  D: 'text-post0-score-poor',
  F: 'text-post0-score-poor',
};

export const GradeAccount: FC<{
  channels: GradeChannel[];
  platforms: string[];
  onPlan: () => void;
}> = ({ channels, platforms, onPlan }) => {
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
    const { data, error } = await seen(gradeAccount(channel.id));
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
    <p className={foldTextClassName}>
      {t(
        'grade_how',
        'Post0 takes the views, likes, comments and shares of your recent posts, as the platform reports them, and counts how many viewers in a hundred liked, commented and shared. An A needs 5 likes, 0.5 comments and 1 share for every 100 views. The steps are Post0 rules of thumb, not numbers from the platform. No AI is used and your numbers stay in Post0.'
      )}
    </p>
  );

  if (!channels.length) {
    return (
      <div>
        {heading}
        <ConnectChannel>
          {t(
            'grade_no_channels',
            'Connect a channel first. Grades work for these for now: {{platforms}}.',
            { platforms: platforms.join(', ') }
          )}
        </ConnectChannel>
      </div>
    );
  }

  if (result) {
    // the grades are letters, so A is the first and F the last
    const byGrade = [...result.subjects].sort((a, b) =>
      a.grade.localeCompare(b.grade)
    );
    const best = byGrade[0];
    const worst = byGrade[byGrade.length - 1];
    const isGood = (grade: Grade) => grade === 'A' || grade === 'B';
    return (
      <div
        ref={resultRef}
        tabIndex={-1}
        className="max-w-[760px] mx-auto flex flex-col gap-[28px] outline-none"
      >
        <div className="flex flex-col gap-[10px] text-center">
          <p className="text-[15px] text-post0-muted [overflow-wrap:anywhere]">
            {result.channel.name}
          </p>
          <ResultHeadline>
            {!result.grade
              ? t(
                  'grade_too_few',
                  'Not enough views to grade yet. Post0 needs 100 views on your recent posts, and it found {{views}}.',
                  { views: result.views.toLocaleString() }
                )
              : isGood(worst.grade)
              ? t('grade_all_good', 'Viewers react well to your posts.')
              : isGood(best.grade)
              ? t('grade_mixed', '{{good}}, but {{bad}}.', {
                  good: subjects[best.key].good,
                  bad: subjects[worst.key].bad,
                })
              : t('grade_all_low', 'Few viewers react to your posts yet.')}
          </ResultHeadline>
        </div>
        {result.grade && (
          <BigNumbers>
            <BigNumber
              value={result.grade}
              label={t('grade_overall', 'Your grade')}
              className={GRADE_COLORS[result.grade]}
            />
          </BigNumbers>
        )}
        {result.subjects.length > 0 && (
          <ResultCard title={t('grade_report', 'Your report')}>
            <ul className={resultRowsClassName}>
              {result.subjects.map((subject) => (
                <li
                  key={subject.key}
                  className="flex items-start gap-[16px] py-[14px]"
                >
                  <span
                    aria-hidden="true"
                    className={clsx(
                      'shrink-0 w-[32px] text-[30px] leading-[1.05] font-[700]',
                      GRADE_COLORS[subject.grade]
                    )}
                  >
                    {subject.grade}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[17px] leading-[1.4] font-[600]">
                      {subjects[subject.key].name}
                      <span className="sr-only">
                        {': '}
                        {t('grade_label', 'Grade {{grade}}', {
                          grade: subject.grade,
                        })}
                      </span>
                    </p>
                    {/* one thing to try at a time */}
                    {subject === worst && !isGood(subject.grade) && (
                      <p className="mt-[2px] text-[15px] leading-[1.5] text-post0-muted">
                        {subjects[subject.key].tip}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={onPlan}
              className={`${pillPrimaryClassName} mt-[8px] flex w-full min-h-[56px] px-[20px] text-[17px]`}
            >
              {t('grade_plan', 'See what to post next')}
            </button>
          </ResultCard>
        )}
        <Folds>
          {result.subjects.length > 0 && (
            <Fold title={t('grade_numbers', 'Your numbers')}>
              <div className={foldTextClassName}>
                {result.subjects.map(({ key, per100 }) => (
                  <p key={key}>
                    {t(
                      'grade_per100',
                      '{{unit}} for every 100 views: {{count}}',
                      { count: per100, unit: subjects[key].unit }
                    )}
                  </p>
                ))}
                <p>
                  {t(
                    'grade_views',
                    'From {{views}} views of your recent posts',
                    {
                      views: result.views.toLocaleString(),
                    }
                  )}
                </p>
              </div>
            </Fold>
          )}
          <Fold title={t('how_this_works', 'How this works')}>{how}</Fold>
        </Folds>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setResult(null)}
            className={`${pillOutlineClassName} inline-flex h-[44px] px-[20px] text-[14px]`}
          >
            {t('grade_another', 'Grade another channel')}
          </button>
        </div>
      </div>
    );
  }

  if (working) {
    return (
      <Working
        steps={[
          t('grade_step_read', 'Reading the numbers of your posts'),
          t('grade_step_count', 'Counting who liked, commented and shared'),
          t('grade_step_grade', 'Working out your grades'),
        ]}
      />
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (channel) {
          void run();
        }
      }}
    >
      {heading}
      <div className="max-w-[760px] mx-auto flex flex-col gap-[16px]">
        <ChannelPicker
          channels={channels}
          picked={channel}
          onPick={setPicked}
        />
        <div className="flex flex-wrap items-center gap-[8px]">
          <button
            type="submit"
            disabled={!channel}
            className={`${pillPrimaryClassName} inline-flex ms-auto h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {t('grade_run', 'Grade my channel')}
          </button>
        </div>
        <Folds>
          <Fold title={t('how_this_works', 'How this works')}>{how}</Fold>
        </Folds>
      </div>
    </form>
  );
};
