import { FC } from 'react';
import Link from 'next/link';
import {
  LaunchpadLogo,
  launchpadDay,
  launchpadTitleClassName,
} from '@post0/frontend/components/launchpad/launchpad.chrome';
import { LaunchpadVote } from '@post0/frontend/components/launchpad/launchpad.vote';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import {
  LAUNCHPAD_PRICES,
  LaunchpadPrice,
  LaunchpadWeek,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

export const LaunchpadWeekList: FC<{
  shown: LaunchpadWeek;
  voted: string[];
  signedIn: boolean;
}> = ({
  shown: { week, open, thisWeek, lastWeek, products },
  voted,
  signedIn,
}) => (
  <div className="mx-auto max-w-[760px] px-[20px] pb-[72px] pt-[36px]">
    <h1 className={launchpadTitleClassName}>
      {open
        ? 'Launching this week'
        : week === lastWeek
        ? 'Last week'
        : `Week of ${launchpadDay(week)}`}
    </h1>
    <p className="mb-[24px] mt-[12px] text-[18px] leading-[1.45] text-post0-muted">
      {open
        ? `Upvote the ones you like. Voting ends on Sunday ${launchpadDay(
            week,
            6
          )}.`
        : `Final votes for the week of ${launchpadDay(week)}.`}
    </p>
    <nav aria-label="Choose a week" className="mb-[12px] flex gap-[8px]">
      {[
        { href: '/launchpad', label: 'This week', on: week === thisWeek },
        {
          href: `/launchpad?week=${lastWeek}`,
          label: 'Last week',
          on: week === lastWeek,
        },
      ].map(({ href, label, on }) => (
        <Link
          key={label}
          href={href}
          aria-current={on ? 'page' : undefined}
          className={`inline-flex h-[44px] px-[18px] text-[15px] ${
            on ? pillPrimaryClassName : pillOutlineClassName
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>

    {products.length ? (
      <ol>
        {products.map((product, index) => (
          <li
            key={product.id}
            className="flex items-center gap-[14px] border-b border-post0-line py-[16px]"
          >
            <span className="w-[22px] shrink-0 text-end text-[16px] font-[600] tabular-nums text-post0-muted">
              {index + 1}
            </span>
            <Link
              href={`/launchpad/${product.slug}`}
              className="flex min-w-0 flex-1 items-center gap-[14px] rounded-[16px] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
            >
              <LaunchpadLogo
                product={product}
                className="h-[64px] w-[64px] rounded-[16px]"
              />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="block text-[18px] font-[700]">
                  {product.name}
                </span>
                <span className="mt-[2px] block text-[15px] leading-[1.35]">
                  {product.tagline}
                </span>
                <span className="mt-[4px] block text-[14px] text-post0-muted">
                  {product.categories[0]} ·{' '}
                  {LAUNCHPAD_PRICES[product.price as LaunchpadPrice]}
                </span>
              </span>
            </Link>
            {open ? (
              <LaunchpadVote
                product={product}
                voted={voted.includes(product.id)}
                signedIn={signedIn}
                path="/launchpad"
              />
            ) : (
              <span className="w-[58px] shrink-0 text-center text-[16px] font-[700] tabular-nums">
                {product.votes}
                <span className="block text-[13px] font-[400] text-post0-muted">
                  {product.votes === 1 ? 'vote' : 'votes'}
                </span>
              </span>
            )}
          </li>
        ))}
      </ol>
    ) : (
      <div className="border-t border-post0-line py-[40px]">
        <p className="text-[18px] font-[600]">
          {open ? 'Nothing is launching this week yet.' : 'Nothing launched.'}
        </p>
        {open && (
          <>
            <p className="mt-[8px] text-[16px] text-post0-muted">
              New products go live every Monday. The next one is{' '}
              {launchpadDay(week, 7)}.
            </p>
            <Link
              href="/launchpad/new"
              className={`mt-[20px] inline-flex h-[48px] px-[24px] text-[16px] ${pillPrimaryClassName}`}
            >
              Launch your product
            </Link>
          </>
        )}
      </div>
    )}
  </div>
);
