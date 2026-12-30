'use client';

import { FC, ReactNode } from 'react';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { pillPrimaryClassName } from '@post0/frontend/components/design/primitives';
import {
  BigNumber,
  BigNumbers,
  Fold,
  Folds,
  foldTextClassName,
  NumberArrow,
  ResultCard,
  ResultHeadline,
  resultRowsClassName,
  scoreBand,
} from '@post0/frontend/components/design/result';
import { UpgradeButton } from '@post0/frontend/components/seo/seo.weekly';
import {
  HOOK_RULES,
  type HookKind,
} from '@post0/nestjs-libraries/dtos/tools/hook.test.dto';
import type {
  HookPost,
  HookResults,
  HookVersion,
} from '@post0/frontend/components/tools/tools.types';

const shortDate = (date: string) =>
  new Date(date).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });

const timesClassName = (times: number) =>
  times >= HOOK_RULES.works
    ? 'text-post0-score-good'
    : times <= HOOK_RULES.fails
    ? 'text-post0-score-poor'
    : 'text-post0-score-fair';

const AgainButton: FC<{ onClick: () => void; children: ReactNode }> = ({
  onClick,
  children,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`${pillPrimaryClassName} flex w-full max-w-[420px] mx-auto min-h-[56px] px-[20px] text-[17px]`}
  >
    {children}
  </button>
);

const LineRow: FC<{
  post: HookVersion & { url?: string };
  children: ReactNode;
}> = ({ post, children }) => (
  <li className="flex items-center gap-[14px] py-[14px]">
    <span
      className={clsx(
        'shrink-0 w-[44px] text-[26px] leading-none font-[700] tracking-[-0.03em] tabular-nums',
        scoreBand(post.score).className
      )}
    >
      {post.score}
    </span>
    <div className="min-w-0 flex-1">
      {post.url ? (
        <a
          href={post.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[16px] leading-[1.35] font-[600] underline-offset-2 hover:underline [overflow-wrap:anywhere]"
        >
          {post.line}
        </a>
      ) : (
        <span className="text-[16px] leading-[1.35] font-[600] [overflow-wrap:anywhere]">
          {post.line}
        </span>
      )}
      <p className="mt-[2px] text-[13px] text-post0-muted">{children}</p>
    </div>
  </li>
);

const PostRow: FC<{ post: HookPost }> = ({ post }) => {
  const t = useT();
  return (
    <LineRow post={post}>
      {shortDate(post.publishDate)}
      {' · '}
      {t('next_views', '{{views}} views', {
        views: post.views.toLocaleString(),
      })}
      {post.times === null
        ? null
        : ` · ${t('hook_times_usual', '{{times}}x your usual', {
            times: post.times.toLocaleString(),
          })}`}
    </LineRow>
  );
};

const Bar: FC<{
  name: string;
  value: string;
  // out of 1
  size: number;
  times: number | null;
}> = ({ name, value, size, times }) => (
  <li className="py-[12px]">
    <div className="flex items-baseline justify-between gap-[12px] text-[15px]">
      <span className="font-[600]">{name}</span>
      <span className="text-end text-[14px] text-post0-muted">{value}</span>
    </div>
    <div className="mt-[8px] h-[10px] overflow-hidden rounded-full bg-post0-fill-strong">
      <div
        className={clsx(
          'h-full rounded-full bg-current',
          times === null ? 'text-post0-muted' : timesClassName(times)
        )}
        style={{ width: `${Math.round(size * 100)}%` }}
      />
    </div>
  </li>
);

export const HookOutcome: FC<{
  results: HookResults;
  onAgain: () => void;
}> = ({ results, onAgain }) => {
  const t = useT();
  const [last, ...others] = results.posts;

  const verdict = ({ score, times }: HookPost) => {
    if (times === null) {
      return t('next_too_few', 'Too early to tell');
    }
    const high = score >= HOOK_RULES.highScore;
    if (times >= HOOK_RULES.works) {
      return high
        ? t('hook_right_up', 'The score was right. This one worked.')
        : t('hook_wrong_up', 'We scored it too low. People liked it.');
    }
    if (times <= HOOK_RULES.fails) {
      return high
        ? t('hook_wrong_down', 'We scored it too high. Few people stopped.')
        : t('hook_right_down', 'The score was right. Few people stopped.');
    }
    return t('hook_as_usual', 'This one did about as well as usual.');
  };

  return (
    <div className="flex flex-col gap-[28px]">
      {last ? (
        <>
          <div className="flex flex-col gap-[10px] text-center">
            <p className="text-[15px] text-post0-muted [overflow-wrap:anywhere]">
              {last.line}
            </p>
            <ResultHeadline>{verdict(last)}</ResultHeadline>
            {last.times === null && (
              <p className="text-[15px] leading-[1.45] text-post0-muted">
                {t(
                  'hook_no_usual',
                  'Post0 needs 5 posts on this channel that are at least 7 days old to know your usual views.'
                )}
              </p>
            )}
          </div>
          <BigNumbers>
            <BigNumber
              value={last.score}
              label={t('hook_score_before', 'Score before')}
              className={scoreBand(last.score).className}
            />
            {last.times !== null && (
              <>
                <NumberArrow />
                <BigNumber
                  value={t('next_times', '{{times}}x', {
                    times: last.times.toLocaleString(),
                  })}
                  label={t('next_times_label', 'your usual views')}
                  className={timesClassName(last.times)}
                  size="text-[clamp(44px,14vw,76px)] sm:text-[116px]"
                />
              </>
            )}
          </BigNumbers>
        </>
      ) : (
        <div className="flex flex-col gap-[10px] text-center">
          <ResultHeadline>
            {results.waiting.length
              ? t('hook_wait', 'Now we wait 7 days')
              : t('hook_nothing', 'Nothing to check yet')}
          </ResultHeadline>
          <p className="text-[15px] leading-[1.45] text-post0-muted">
            {results.waiting.length
              ? t(
                  'hook_wait_text',
                  'Come back when your post is 7 days old to see if the score was right.'
                )
              : t(
                  'hook_nothing_text',
                  'Score a video and post it. Its real views show up here after 7 days.'
                )}
          </p>
        </div>
      )}
      <AgainButton onClick={onAgain}>
        {last || results.waiting.length
          ? t('hook_next_video', 'Score my next video')
          : t('hook_score_video', 'Score a video')}
      </AgainButton>
      {last && (
        <ResultCard title={t('hook_your_scored', 'Your scored posts')}>
          <ul className={resultRowsClassName}>
            {[last, ...others].map((post) => (
              <PostRow key={post.id} post={post} />
            ))}
          </ul>
        </ResultCard>
      )}
      {results.waiting.length > 0 && (
        <ResultCard title={t('hook_waiting', 'Still waiting')}>
          <ul className={resultRowsClassName}>
            {results.waiting.map((post) => (
              <LineRow key={post.id} post={post}>
                {t('hook_ready_at', 'Ready on {{date}}', {
                  date: shortDate(post.readyAt),
                })}
              </LineRow>
            ))}
          </ul>
        </ResultCard>
      )}
      <Folds>
        <Fold title={t('how_this_works', 'How this works')}>
          <div className={foldTextClassName}>
            {results.usual !== null && (
              <p>
                {t(
                  'hook_usual_views',
                  'Usual for this channel: {{views}} views a post.',
                  { views: results.usual.toLocaleString() }
                )}
              </p>
            )}
            <p>
              {t(
                'hook_results_how',
                'Post0 reads up to 30 posts you published with Post0 in the last 90 days, and leaves out the last 7 days because those posts are still getting views. Usual is the middle one of them, so one lucky video does not change it much. No AI is used here and your numbers stay in Post0.'
              )}
            </p>
          </div>
        </Fold>
      </Folds>
    </div>
  );
};

export const HookLessons: FC<{
  results: HookResults;
  onAgain: () => void;
}> = ({ results: { lessons, posts }, onAgain }) => {
  const t = useT();
  const kindNames: Record<HookKind, string> = {
    question: t('hook_kind_question', 'Questions'),
    howTo: t('hook_kind_how_to', 'How-tos'),
    news: t('hook_kind_news', 'News about you'),
    statement: t('hook_kind_statement', 'Statements'),
  };

  if (!lessons) {
    return (
      <div className="flex flex-col items-center gap-[20px] text-center">
        <ResultHeadline>
          {posts.length >= HOOK_RULES.postsToLearn
            ? t(
                'hook_lock_ready',
                'Your {{count}} posts are enough to learn from',
                { count: posts.length }
              )
            : t('hook_lock', 'Learn what works for you')}
        </ResultHeadline>
        <p className="max-w-[520px] text-[15px] leading-[1.45] text-post0-muted">
          {t(
            'hook_lock_text',
            'Pro tells you which kind of first line gets you more views, then points it out in your next score.'
          )}
        </p>
        <UpgradeButton />
        <p className="text-[13px] text-post0-muted">
          {t('hook_lock_free', 'Your free scores and results stay free.')}
        </p>
      </div>
    );
  }

  const all = posts.length > 0 && (
    <Fold title={t('hook_all_posts', 'All scored posts')} aside={posts.length}>
      <ul className="divide-y divide-post0-hair">
        {posts.map((post) => (
          <PostRow key={post.id} post={post} />
        ))}
      </ul>
    </Fold>
  );

  if (lessons.missing) {
    return (
      <div className="flex flex-col gap-[28px]">
        <div className="flex flex-col gap-[10px] text-center">
          <ResultHeadline>
            {t('next_too_few', 'Too early to tell')}
          </ResultHeadline>
          <p className="text-[15px] leading-[1.45] text-post0-muted">
            {t(
              'hook_missing',
              'Post0 needs 10 scored posts that are at least 7 days old, or it could just be luck. You have {{found}}.',
              { found: posts.length }
            )}
          </p>
        </div>
        <AgainButton onClick={onAgain}>
          {t('hook_score_video', 'Score a video')}
        </AgainButton>
        {all && <Folds>{all}</Folds>}
      </div>
    );
  }

  const { kinds, best, worst, scores } = lessons;
  const stands = kinds.find(({ kind }) => kind === (best || worst));
  const most = Math.max(1, ...kinds.map(({ views }) => views));
  const sides = scores && [
    {
      name: t('hook_scored_high', 'Scored 60 or more'),
      ...scores.high,
    },
    { name: t('hook_scored_low', 'Scored under 60'), ...scores.low },
  ];
  return (
    <div className="flex flex-col gap-[28px]">
      <ResultHeadline>
        {best
          ? t('hook_best_kind', '{{kind}} get you the most views', {
              kind: kindNames[best],
            })
          : worst
          ? t('hook_worst_kind', '{{kind}} get you few views', {
              kind: kindNames[worst],
            })
          : t('hook_no_kind', 'No kind of first line stands out yet')}
      </ResultHeadline>
      {stands?.times != null && (
        <BigNumbers>
          <BigNumber
            value={t('next_times', '{{times}}x', {
              times: stands.times.toLocaleString(),
            })}
            label={t('next_times_label', 'your usual views')}
            className={timesClassName(stands.times)}
          />
        </BigNumbers>
      )}
      <AgainButton onClick={onAgain}>
        {best
          ? t('hook_use_lesson', 'Use this in my next video')
          : t('hook_next_video', 'Score my next video')}
      </AgainButton>
      <ResultCard title={t('hook_by_kind', 'Views by kind of first line')}>
        <ul className={resultRowsClassName}>
          {kinds.map(({ kind, posts: count, views, times }) => {
            const early = count < HOOK_RULES.postsOfAKind;
            return (
              <Bar
                key={kind}
                name={kindNames[kind]}
                value={
                  early
                    ? t(
                        'hook_kind_early',
                        '{{views}} views, too few posts ({{posts}})',
                        { views: views.toLocaleString(), posts: count }
                      )
                    : t(
                        'hook_kind_views',
                        '{{views}} views ({{posts}} posts)',
                        {
                          views: views.toLocaleString(),
                          posts: count,
                        }
                      )
                }
                size={views / most}
                times={early ? null : times}
              />
            );
          })}
        </ul>
        <p className="mt-[10px] text-[13px] text-post0-muted">
          {t(
            'hook_hint',
            'This comes from {{count}} posts. It is a good hint, not proof.',
            { count: posts.length }
          )}
        </p>
      </ResultCard>
      {sides && (
        <ResultCard
          title={
            scores.high.views > scores.low.views * 1.3
              ? t('hook_scores_match', 'High scores did get more views')
              : t(
                  'hook_scores_no_match',
                  'Our scores do not match your views yet'
                )
          }
        >
          <ul className={resultRowsClassName}>
            {sides.map(({ name, posts: count, views, times }) => (
              <Bar
                key={name}
                name={name}
                value={t(
                  'hook_kind_views',
                  '{{views}} views ({{posts}} posts)',
                  {
                    views: views.toLocaleString(),
                    posts: count,
                  }
                )}
                size={views / Math.max(1, scores.high.views, scores.low.views)}
                times={times}
              />
            ))}
          </ul>
        </ResultCard>
      )}
      <Folds>
        {all}
        <Fold title={t('how_this_works', 'How this works')}>
          <p className={foldTextClassName}>
            {t(
              'hook_lessons_how',
              'Post0 sorts your scored posts by their first line, then compares the views in the middle of each group with your usual views. It needs 10 posts, and 3 of one kind, before it says anything. A kind works with 1.5 times your usual views or more. These are Post0 rules of thumb.'
            )}
          </p>
        </Fold>
      </Folds>
    </div>
  );
};
