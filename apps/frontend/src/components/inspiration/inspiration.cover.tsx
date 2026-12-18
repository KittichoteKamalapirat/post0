'use client';

import { FC, useState } from 'react';
import clsx from 'clsx';
import { ImageOff } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  Inspiration,
  platformLabel,
  webUrl,
} from '@post0/frontend/components/inspiration/inspiration.types';

// What a video is called when its page gave no title, which is common for
// Instagram.
export const useVideoName = () => {
  const t = useT();
  return (item: Pick<Inspiration, 'title' | 'platform'>) =>
    item.title ||
    t('inspiration_untitled', '{{platform}} video', {
      platform: platformLabel(item.platform),
    });
};

const CoverImage: FC<{ src: string; onFail: () => void }> = ({
  src,
  onFail,
}) => (
  <img
    src={src}
    alt=""
    loading="lazy"
    decoding="async"
    referrerPolicy="no-referrer"
    onError={onFail}
    className="absolute inset-0 w-full h-full object-cover"
  />
);

// The picture of a saved video, filling its parent. With no cover, or one
// that does not load, it shows a quiet tile instead. The title is already next
// to the cover, so the tile does not repeat it.
export const Cover: FC<{
  item: Inspiration;
  className?: string;
}> = ({ item, className }) => {
  const t = useT();
  const cover = webUrl(item.cover);
  const [failed, setFailed] = useState<string | null>(null);

  return (
    <div
      className={clsx(
        'relative w-full h-full overflow-hidden bg-post0-fill',
        className
      )}
    >
      {cover && failed !== cover ? (
        <CoverImage src={cover} onFail={() => setFailed(cover)} />
      ) : (
        <div className="absolute inset-0 p-[14px] flex flex-col items-center justify-center gap-[8px] text-post0-muted">
          <ImageOff size={22} aria-hidden />
          <span className="text-[13px] leading-[1.3] text-center">
            {t('inspiration_no_preview', 'No preview available')}
          </span>
        </div>
      )}
    </div>
  );
};
