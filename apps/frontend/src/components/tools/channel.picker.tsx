'use client';

import { FC, ReactNode } from 'react';
import Link from 'next/link';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { pillPrimaryClassName } from '@post0/frontend/components/design/primitives';
import { ChannelAvatar } from '@post0/frontend/components/ui/channel.avatar.component';
import type { GradeChannel } from '@post0/frontend/components/tools/tools.types';

export const ChannelPicker: FC<{
  channels: GradeChannel[];
  picked?: GradeChannel;
  onPick: (id: string) => void;
}> = ({ channels, picked, onPick }) => {
  const t = useT();
  return (
    <fieldset className="p-[16px] rounded-[18px] bg-white border border-post0-line">
      <legend className="sr-only">{t('grade_pick', 'Pick a channel')}</legend>
      <div className="flex flex-wrap gap-[14px]">
        {channels.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={option.id === picked?.id}
            aria-label={`${option.name} (${option.identifier})`}
            title={option.name}
            onClick={() => onPick(option.id)}
            className="rounded-full p-[4px]"
          >
            <ChannelAvatar
              integration={{ ...option, picture: option.picture || '' }}
              on={option.id === picked?.id}
            />
          </button>
        ))}
      </div>
      <p className="mt-[10px] text-[15px] font-[600] [overflow-wrap:anywhere]">
        {picked?.name}
      </p>
    </fieldset>
  );
};

// Takes the place of a tool that has no channel to read
export const ConnectChannel: FC<{ children: ReactNode }> = ({ children }) => {
  const t = useT();
  return (
    <div className="max-w-[760px] mx-auto flex flex-col items-center gap-[14px] p-[24px] rounded-[18px] bg-white border border-post0-line text-center">
      <p className="text-[15px] text-post0-muted">{children}</p>
      <Link
        href="/channels"
        className={`${pillPrimaryClassName} inline-flex h-[44px] px-[20px] text-[14px]`}
      >
        {t('grade_connect', 'Connect a channel')}
      </Link>
    </div>
  );
};
