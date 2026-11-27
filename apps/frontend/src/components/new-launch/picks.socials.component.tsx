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
      size={16}
      className="absolute z-10 bottom-0 -end-[5px]"
      tileClassName="rounded-[4px] min-w-[16px] min-h-[16px]"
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
          className="rounded-[8px] min-w-[40px] min-h-[40px]"
          alt={integration.identifier}
          width={40}
          height={40}
        />
        <PlatformBadge integration={integration} />
      </div>
      <div className="flex-1 min-w-0 truncate text-[14px] font-[600]">
        {integration.name}
      </div>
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
