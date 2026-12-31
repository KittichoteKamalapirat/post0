import { FC } from 'react';
import Link from 'next/link';
import { LaunchpadScene } from '@post0/frontend/components/launchpad/launchpad.beach';
import {
  LaunchpadLogo,
  launchpadButtonClassName,
  launchpadCardClassName,
  launchpadChosenClassName,
  launchpadDay,
  launchpadHeadingClassName,
  launchpadOutlineClassName,
  launchpadTitleClassName,
} from '@post0/frontend/components/launchpad/launchpad.chrome';
import { LaunchpadVote } from '@post0/frontend/components/launchpad/launchpad.vote';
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
  <>
    <LaunchpadScene />
    <div className="relative mx-auto grid max-w-[1080px] gap-x-[56px] px-[16px] pb-[48px] pt-[20px] sm:px-[24px] lg:grid-cols-[minmax(0,1fr)_300px]">
      <div>
        <h1 className={`pe-[110px] lg:pe-0 ${launchpadTitleClassName}`}>
          {open
            ? 'Launching this week'
            : week === lastWeek
            ? 'Last week'
            : `Week of ${launchpadDay(week)}`}
        </h1>
        <p className="mb-[18px] mt-[6px] pe-[110px] text-[16px] leading-[1.4] lg:pe-0">
          {open
            ? `Voting ends on Sunday ${launchpadDay(week, 6)}`
            : `Final votes for the week of ${launchpadDay(week)}.`}
        </p>
        <nav aria-label="Choose a week" className="mb-[14px] flex gap-[8px]">
          {[
            { href: '/', label: 'This week', on: week === thisWeek },
            {
              href: `/?week=${lastWeek}`,
              label: 'Last week',
              on: week === lastWeek,
            },
          ].map(({ href, label, on }) => (
            <Link
              key={label}
              href={href}
              aria-current={on ? 'page' : undefined}
              className={`inline-flex h-[44px] px-[16px] text-[15px] ${
                on ? launchpadChosenClassName : launchpadOutlineClassName
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>

        {products.length ? (
          <ol className={`px-[14px] py-[2px] ${launchpadCardClassName}`}>
            {products.map((product, index) => (
              <li
                key={product.id}
                className="flex items-center gap-[12px] border-b border-post0-line py-[13px] last:border-0 sm:gap-[18px] sm:py-[16px]"
              >
                <Link
                  href={`/${product.slug}`}
                  className="flex min-w-0 flex-1 items-center gap-[12px] rounded-[16px] focus-visible:ring-2 focus-visible:ring-post0-ink sm:gap-[18px]"
                >
                  <LaunchpadLogo
                    product={product}
                    className="h-[60px] w-[60px] sm:h-[68px] sm:w-[68px]"
                  />
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="launchpad-display block text-[19px] leading-[1.2]">
                      {index + 1}. {product.name}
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
                    path="/"
                  />
                ) : (
                  <span className="w-[54px] shrink-0 sm:w-[60px] text-center text-[16px] font-[800] tabular-nums">
                    {product.votes}
                    <span className="block text-[13px] font-[600] text-post0-muted">
                      {product.votes === 1 ? 'vote' : 'votes'}
                    </span>
                  </span>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <div className={`px-[18px] py-[28px] ${launchpadCardClassName}`}>
            <p className={`text-[21px] ${launchpadHeadingClassName}`}>
              {open
                ? 'Nothing is launching this week yet.'
                : 'Nothing launched.'}
            </p>
            {open && (
              <p className="mt-[8px] text-[16px] text-post0-muted">
                New products go live every Monday. The next one is{' '}
                {launchpadDay(week, 7)}.
              </p>
            )}
          </div>
        )}
      </div>
      <aside className="mt-[24px] lg:mt-[130px]">
        <section className={`p-[18px] ${launchpadCardClassName}`}>
          <h2 className={`text-[19px] ${launchpadHeadingClassName}`}>
            Launching soon?
          </h2>
          <p className="mb-[14px] mt-[6px] text-[16px] leading-[1.4]">
            Paste your link and we fill in the rest. It is free, and goes live
            next Monday.
          </p>
          <Link
            href="/new"
            className={`flex h-[48px] w-full text-[16px] ${launchpadButtonClassName}`}
          >
            Launch yours
          </Link>
        </section>
      </aside>
    </div>
  </>
);
