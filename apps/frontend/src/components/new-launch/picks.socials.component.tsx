'use client';

import { FC } from 'react';
import SafeImage from '@gitroom/react/helpers/safe.image';
import { useLaunchStore } from '@gitroom/frontend/components/new-launch/store';
import { useExistingData } from '@gitroom/frontend/components/launches/helpers/use.existing.data';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import { Check } from '@gitroom/frontend/components/launches/tags.component';
import { Integrations } from '@gitroom/frontend/components/launches/calendar.context';

export const PlatformBadge: FC<{ integration: Integrations }> = ({ integration }) => {
  return integration.identifier === 'youtube' ? (
    <img
      src="/icons/platforms/youtube.svg"
      className="absolute z-10 bottom-0 -end-[5px] min-w-[16px]"
      width={16}
    />
  ) : (
    <SafeImage
      src={`/icons/platforms/${integration.identifier}.png`}
      className="rounded-[4px] absolute z-10 bottom-0 -end-[5px] min-w-[16px] min-h-[16px]"
      alt={integration.identifier}
      width={16}
      height={16}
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
