'use client';

import { FC } from 'react';
import clsx from 'clsx';
import SafeImage from '@gitroom/react/helpers/safe.image';
import { useLaunchStore } from '@gitroom/frontend/components/new-launch/store';
import { useShallow } from 'zustand/react/shallow';
import { useExistingData } from '@gitroom/frontend/components/launches/helpers/use.existing.data';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import {
  GroupedCard,
  platformIcon,
} from '@gitroom/frontend/components/design/primitives';

// The "Publish to" list: every channel as a grouped row with an iOS switch.
export const PicksSocialsComponent: FC = () => {
  const exising = useExistingData();

  const {
    locked,
    addOrRemoveSelectedIntegration,
    integrations,
    selectedIntegrations,
  } = useLaunchStore(
    useShallow((state) => ({
      integrations: state.integrations,
      selectedIntegrations: state.selectedIntegrations,
      addOrRemoveSelectedIntegration: state.addOrRemoveSelectedIntegration,
      locked: state.locked,
    }))
  );

  const channels = integrations.filter((f) => {
    if (exising.integration) {
      return f.id === exising.integration;
    }
    return !f.inBetweenSteps && !f.disabled;
  });
  const columns = channels.length > 1 ? 2 : 1;

  return (
    <GroupedCard
      className={clsx(
        'grid',
        columns === 2 ? 'grid-cols-2' : 'grid-cols-1',
        locked && 'opacity-50 pointer-events-none'
      )}
    >
      {channels.map((integration, index) => {
        const selected =
          selectedIntegrations.findIndex(
            (p) => p.integration.id === integration.id
          ) !== -1;
        return (
          <button
            key={integration.id}
            type="button"
            role="switch"
            aria-checked={selected}
            aria-label={integration.name}
            onClick={() => {
              if (exising.integration) {
                return;
              }
              addOrRemoveSelectedIntegration(integration, {});
            }}
            className={clsx(
              'relative min-w-0 h-[60px] flex items-center gap-[12px] px-[14px] text-start outline-none transition-colors hover:bg-[var(--post0-row-hover)] focus-visible:bg-[var(--post0-row-hover)]',
              columns === 2 &&
                index % 2 === 0 &&
                'border-e border-[var(--post0-hair)]'
            )}
          >
            {index >= columns && (
              <span
                aria-hidden="true"
                className="absolute top-0 start-[62px] end-0 h-px bg-[var(--post0-hair)]"
              />
            )}
            <span
              className={clsx(
                'relative shrink-0 transition-[filter] duration-300',
                !selected && 'grayscale'
              )}
            >
              <ImageWithFallback
                fallbackSrc="/no-picture.jpg"
                src={integration.picture || '/no-picture.jpg'}
                className="rounded-full w-[36px] h-[36px] min-w-[36px] min-h-[36px]"
                alt=""
                width={36}
                height={36}
              />
              <SafeImage
                src={platformIcon(integration.identifier)}
                className="rounded-[4px] absolute z-10 -bottom-[2px] -end-[4px] min-w-[16px] min-h-[16px] ring-2 ring-white"
                alt={integration.identifier}
                width={16}
                height={16}
              />
            </span>
            <span className="flex-1 min-w-0 truncate text-[15px] font-[500] text-[var(--post0-ink)]">
              {integration.name}
            </span>
            <Switch on={selected} />
          </button>
        );
      })}
    </GroupedCard>
  );
};

const Switch: FC<{ on: boolean }> = ({ on }) => (
  <span
    aria-hidden="true"
    className={clsx(
      'shrink-0 w-[44px] h-[26px] rounded-full p-[2px] flex transition-colors',
      on ? 'bg-[var(--post0-ink)]' : 'bg-[var(--post0-fill-strong)]'
    )}
  >
    <span
      className={clsx(
        'w-[22px] h-[22px] rounded-full bg-white shadow-[0_1px_3px_rgba(36,43,46,0.2)] transition-transform',
        on && 'translate-x-[18px] rtl:-translate-x-[18px]'
      )}
    />
  </span>
);
