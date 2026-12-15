'use client';

import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import { FC } from 'react';
import { useLaunchStore } from '@post0/frontend/components/new-launch/store';
import { useExistingData } from '@post0/frontend/components/launches/helpers/use.existing.data';
import ImageWithFallback from '@post0/react/helpers/image.with.fallback';
import { Check } from '@post0/frontend/components/launches/tags.component';
import { Integrations } from '@post0/frontend/components/launches/calendar.context';

export const PlatformBadge: FC<{ integration: Integrations }> = ({ integration }) => {
  return (
    <PlatformIcon
      identifier={integration.identifier}
      size={20}
      className="absolute z-10 -bottom-[4px] -end-[8px]"
      tileClassName="border border-fifth"
    />
  );
};

// a channel row with a checkbox, for the phone sheets
export const IntegrationListRow: FC<{
  integration: Integrations;
  selected: boolean;
  onClick: () => void;
}> = ({ integration, selected, onClick }) => {
  return (
    <div
      onClick={onClick}
      className="flex items-center gap-[12px] py-[8px] cursor-pointer select-none"
    >
      <div className="relative">
        <ImageWithFallback
          fallbackSrc="/no-picture.jpg"
          src={integration.picture || '/no-picture.jpg'}
          className="rounded-full object-cover w-[44px] h-[44px]"
          alt={integration.identifier}
          width={44}
          height={44}
        />

      </div>
      <div className="flex-1 min-w-0 truncate text-[14px] font-[600]">
        {integration.name}
        {integration.display && <small className="block truncate font-normal text-post0-muted">@{integration.display.replace(/^@+/, '')}</small>}
      </div>
      <PlatformIcon identifier={integration.identifier} size={29} />
      <Check onChange={() => {}} value={selected} />
    </div>
  );
};

// the channels a post can go to: an existing post keeps its own
export const useAvailableIntegrations = () => {
  const exising = useExistingData();
  const integrations = useLaunchStore((state) => state.integrations);
  return integrations.filter((f) => {
    if (exising.integration) {
      return (
        f.id === exising.integration ||
        !!exising.siblings?.some((sibling) => sibling.integration === f.id)
      );
    }
    return !f.inBetweenSteps && !f.disabled;
  });
};
