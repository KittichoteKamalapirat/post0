'use client';

import { FC, useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import {
  signInFor,
  useLaunchpadActions,
  useLaunchpadVotes,
} from '@post0/frontend/components/launchpad/use.launchpad';

// The product somebody wanted to vote for before signing in. Kept in this tab
// and not in the address, where a link could make other people vote
const WANTED = 'launchpad-vote';

export const LaunchpadVote: FC<{
  product: { id: string; name: string; votes: number };
  voted: boolean;
  signedIn: boolean;
  path: string;
  wide?: boolean;
}> = ({ product, voted: votedBefore, signedIn, path, wide }) => {
  const { vote } = useLaunchpadActions();
  const [voted, setVoted] = useState(votedBefore);
  const { votes, setVotes } = useLaunchpadVotes(product);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const change = useCallback(
    async (next: boolean) => {
      setBusy(true);
      setProblem('');
      setVoted(next);
      setVotes(votes + (next ? 1 : -1));
      const answer = await vote(product.id, next);
      if ('data' in answer) {
        setVotes(answer.data.votes);
      } else {
        setVoted(!next);
        setVotes(votes);
        setProblem(answer.error);
      }
      setBusy(false);
    },
    [product.id, votes]
  );

  useEffect(() => {
    if (!signedIn || sessionStorage.getItem(WANTED) !== product.id) {
      return;
    }
    sessionStorage.removeItem(WANTED);
    if (!votedBefore) {
      change(true);
    }
  }, []);

  const press = () => {
    if (!signedIn) {
      sessionStorage.setItem(WANTED, product.id);
      signInFor(path);
      return;
    }
    change(!voted);
  };

  return (
    <span className={clsx('relative', wide ? 'flex-1' : 'shrink-0')}>
      <button
        type="button"
        onClick={press}
        disabled={busy}
        aria-pressed={voted}
        aria-label={`${voted ? 'Remove your upvote from' : 'Upvote'} ${
          product.name
        }, ${votes} ${votes === 1 ? 'vote' : 'votes'}`}
        className={clsx(
          'flex items-center justify-center gap-[6px] whitespace-nowrap rounded-[2px] border font-[700] tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-post0-ink focus-visible:ring-offset-2 focus-visible:ring-offset-post0-canvas',
          wide
            ? 'h-[52px] w-full min-w-[150px] px-[16px] text-[16px]'
            : 'h-[60px] w-[54px] flex-col text-[18px] sm:h-[66px] sm:w-[60px]',
          voted
            ? 'border-[color:var(--launchpad-orange)] bg-[color:var(--launchpad-orange)] text-black'
            : 'border-post0-hair-strong bg-post0-canvas text-post0-ink hover:border-post0-ink'
        )}
      >
        <svg
          width="16"
          height="13"
          viewBox="0 0 16 13"
          aria-hidden="true"
          className={clsx(!voted && 'text-[color:var(--launchpad-arrow)]')}
        >
          <path
            d="M8 1.5L15 12H1z"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
        {wide && (voted ? 'Upvoted' : 'Upvote')} {votes}
      </button>
      <span
        role="alert"
        className={clsx(
          'text-[13px] text-post0-accent',
          problem &&
            'absolute end-0 top-full z-10 mt-[4px] w-max max-w-[240px] rounded-[2px] border border-post0-line bg-post0-canvas px-[10px] py-[6px]'
        )}
      >
        {problem}
      </span>
    </span>
  );
};
