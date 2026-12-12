'use client';

import { MediaBox } from '@post0/frontend/components/media/media.component';

export const MediaLayoutComponent = () => {
  return (
    <div className="flex flex-1 min-w-0 flex-col gap-[15px] transition-all">
      <MediaBox setMedia={() => {}} closeModal={() => {}} standalone={true} />
    </div>
  );
};
