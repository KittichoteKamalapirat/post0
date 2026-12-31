import { FC } from 'react';
import Link from 'next/link';
import {
  LaunchpadLogo,
  launchpadDay,
  launchpadTitleClassName,
} from '@post0/frontend/components/launchpad/launchpad.chrome';
import { LaunchpadVote } from '@post0/frontend/components/launchpad/launchpad.vote';
import { pillPrimaryClassName } from '@post0/frontend/components/design/primitives';
import {
  LAUNCHPAD_PRICES,
  LaunchpadPrice,
  LaunchpadProductView,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

// Makers wrote these addresses, so search engines are told that we did not
const linkProps = { target: '_blank', rel: 'ugc noopener' };
const linkClassName = 'font-[600] underline underline-offset-2';

export const LaunchpadProduct: FC<{
  product: LaunchpadProductView & { open: boolean };
  voted: boolean;
  signedIn: boolean;
}> = ({ product, voted, signedIn }) => {
  const maker = product.makerName || (product.makerX && `@${product.makerX}`);
  const facts = [
    {
      name: 'Made by',
      value:
        maker &&
        (product.makerX ? (
          <a
            href={`https://x.com/${product.makerX}`}
            className={linkClassName}
            {...linkProps}
          >
            {maker}
          </a>
        ) : (
          maker
        )),
    },
    {
      name: product.categories.length > 1 ? 'Categories' : 'Category',
      value: product.categories.join(', '),
    },
    {
      name: 'Price',
      value: LAUNCHPAD_PRICES[product.price as LaunchpadPrice],
    },
    { name: 'Offer', value: product.offer },
    {
      name: 'More',
      value: (product.storeUrl || product.videoUrl) && (
        <span className="flex flex-wrap gap-x-[16px]">
          {!!product.storeUrl && (
            <a
              href={product.storeUrl}
              className={linkClassName}
              {...linkProps}
            >
              Get the app
            </a>
          )}
          {!!product.videoUrl && (
            <a
              href={product.videoUrl}
              className={linkClassName}
              {...linkProps}
            >
              Watch the video
            </a>
          )}
        </span>
      ),
    },
  ].filter(({ value }) => value);

  return (
    <div className="mx-auto max-w-[760px] px-[20px] pb-[72px] pt-[12px] [overflow-wrap:anywhere]">
      <Link
        href={product.open ? '/launchpad' : `/launchpad?week=${product.week}`}
        className="inline-flex min-h-[44px] items-center text-[16px] font-[600]"
      >
        ‹{' '}
        {product.open ? 'This week' : `Week of ${launchpadDay(product.week)}`}
      </Link>
      <div className="mt-[12px] flex items-center gap-[16px]">
        <LaunchpadLogo
          product={product}
          className="h-[72px] w-[72px] rounded-[18px]"
        />
        <h1 className={`min-w-0 ${launchpadTitleClassName}`}>{product.name}</h1>
      </div>
      <p className="mt-[18px] text-[21px] leading-[1.35]">{product.tagline}</p>
      <div className="mt-[22px] flex flex-wrap items-center gap-[12px] sm:max-w-[440px]">
        {product.open ? (
          <LaunchpadVote
            product={product}
            voted={voted}
            signedIn={signedIn}
            path={`/launchpad/${product.slug}`}
            wide
          />
        ) : (
          <span className="flex-1 text-[17px] font-[600] tabular-nums">
            {product.votes} {product.votes === 1 ? 'vote' : 'votes'}
          </span>
        )}
        <a
          href={product.url}
          className={`flex h-[48px] min-w-[150px] flex-1 px-[24px] text-[16px] ${pillPrimaryClassName}`}
          {...linkProps}
        >
          Visit site
        </a>
      </div>
      <p className="mt-[28px] max-w-[60ch] whitespace-pre-line text-[17px] leading-[1.55]">
        {product.description}
      </p>
      <dl className="mt-[24px] grid grid-cols-[auto_1fr] gap-x-[24px] gap-y-[8px] text-[16px]">
        {facts.map(({ name, value }) => (
          <div key={name} className="contents">
            <dt className="text-post0-muted">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {!!product.picture && (
        <img
          src={product.picture}
          alt={`${product.name} in a picture`}
          className="mt-[32px] w-full rounded-[24px] border border-post0-line"
        />
      )}
      {!!product.story && (
        <section className="mt-[32px]">
          <h2 className="text-[20px] font-[700]">Why it was made</h2>
          <p className="mt-[8px] max-w-[60ch] whitespace-pre-line text-[17px] leading-[1.55]">
            {product.story}
          </p>
        </section>
      )}
    </div>
  );
};
