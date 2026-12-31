'use client';

import { FC } from 'react';
import { useLaunchpadVotes } from '@post0/frontend/components/launchpad/use.launchpad';
import type { LaunchpadProductView } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

// Half a row has to be wider than the widest screen, also with one product
const HALF = 40;
const SECONDS_EACH = 4;

type Listed = Pick<LaunchpadProductView, 'id' | 'name' | 'votes'>;

const TapeItem: FC<{ product: Listed }> = ({ product }) => {
  const { votes } = useLaunchpadVotes(product);
  return (
    <span className="whitespace-nowrap px-[12px] py-[9px]">
      {product.name}{' '}
      <b className="ms-[3px] tabular-nums text-[color:var(--launchpad-note)]">
        <span className="text-[10px]">▲</span> {votes}
      </b>
    </span>
  );
};

// The list below says the same, so a screen reader skips this
export const LaunchpadTape: FC<{ products: Listed[] }> = ({ products }) => {
  if (!products.length) {
    return null;
  }
  const copies = Math.ceil(HALF / products.length) * 2;
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden border-y border-post0-line bg-post0-fill text-[14px]"
    >
      <div
        className="launchpad-tape flex w-max"
        style={{
          animationDuration: `${
            (copies / 2) * products.length * SECONDS_EACH
          }s`,
        }}
      >
        {Array.from({ length: copies }, (_, copy) =>
          products.map((product) => (
            <TapeItem key={`${copy}-${product.id}`} product={product} />
          ))
        )}
      </div>
    </div>
  );
};
