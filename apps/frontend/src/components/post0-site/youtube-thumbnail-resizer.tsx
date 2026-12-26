'use client';

import { useEffect, useState } from 'react';
import {
  Choice,
  ErrorNote,
  PictureDrop,
  usePicture,
} from '@post0/frontend/components/post0-site/instagram-image-splitter';
import {
  YOUTUBE_THUMBNAIL_MAX_MB,
  YOUTUBE_THUMBNAIL_SIZES,
} from '@post0/frontend/components/post0-site/post0-tools';

// Resizes one picture to a YouTube thumbnail in the browser. Nothing is
// uploaded.

const FITS = [
  { id: 'crop', label: 'Crop to fill' },
  { id: 'blur', label: 'Fit with blurred background' },
];

type Thumbnail = { url: string; name: string; bytes: number };

const drawThumbnail = async (
  image: HTMLImageElement,
  width: number,
  height: number,
  fit: string
): Promise<Thumbnail | null> => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.imageSmoothingQuality = 'high';
  const cover = Math.max(
    width / image.naturalWidth,
    height / image.naturalHeight
  );
  const drawAt = (scale: number) => {
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    context.drawImage(
      image,
      (width - drawWidth) / 2,
      (height - drawHeight) / 2,
      drawWidth,
      drawHeight
    );
  };
  if (fit === 'blur') {
    context.filter = `blur(${Math.round(width / 40)}px) brightness(0.8)`;
    drawAt(cover * 1.1);
    context.filter = 'none';
    drawAt(Math.min(width / image.naturalWidth, height / image.naturalHeight));
  } else {
    drawAt(cover);
  }
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.92)
  );
  if (!blob) return null;
  return {
    url: URL.createObjectURL(blob),
    name: `post0-youtube-thumbnail-${width}x${height}.jpg`,
    bytes: blob.size,
  };
};

const fileSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export const YouTubeThumbnailResizer = () => {
  const { picture, error, onFile } = usePicture();
  const [sizeId, setSizeId] = useState('hd');
  const [fit, setFit] = useState('crop');
  const [thumbnail, setThumbnail] = useState<Thumbnail | null>(null);
  const size =
    YOUTUBE_THUMBNAIL_SIZES.find((item) => item.id === sizeId) ||
    YOUTUBE_THUMBNAIL_SIZES[0];

  useEffect(() => {
    // The old link is revoked below, so never show it again.
    setThumbnail(null);
    if (!picture) return;
    let cancelled = false;
    let made: Thumbnail | null = null;
    drawThumbnail(picture, size.width, size.height, fit)
      .then((result) => {
        made = result;
        if (cancelled) {
          if (result) URL.revokeObjectURL(result.url);
          return;
        }
        setThumbnail(result);
      })
      .catch(() => {
        // An out-of-memory canvas leaves no thumbnail; the prompt stays.
      });
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made.url);
    };
  }, [picture, size.width, size.height, fit]);

  // Enlarged when the main picture is drawn bigger than its own pixels:
  // filling the frame when cropping, fitting inside it with a background.
  const small =
    picture &&
    (fit === 'crop' ? Math.max : Math.min)(
      size.width / picture.naturalWidth,
      size.height / picture.naturalHeight
    ) > 1;

  return (
    <div>
      <PictureDrop onFile={onFile} picture={picture} />
      <ErrorNote error={error} />
      <div className="mt-6 grid gap-3">
        <Choice
          label="Thumbnail size"
          options={YOUTUBE_THUMBNAIL_SIZES}
          value={sizeId}
          onChange={setSizeId}
        />
        <Choice label="Fit" options={FITS} value={fit} onChange={setFit} />
      </div>
      {thumbnail && (
        <div className="mt-6">
          <img
            src={thumbnail.url}
            alt="Your resized thumbnail"
            className={`rounded-[8px] border border-[#e5dfd5] ${
              size.height > size.width
                ? 'max-h-[480px]'
                : 'w-full max-w-[640px]'
            }`}
          />
          <p className="mt-3 text-sm text-[#625f58]">
            {size.width}×{size.height} JPG, {fileSize(thumbnail.bytes)} (YouTube
            allows up to {YOUTUBE_THUMBNAIL_MAX_MB} MB).
          </p>
          {small && (
            <p className="mt-2 rounded-[6px] bg-[#f3f0ea] p-3 text-sm text-[#3f3b35]">
              Your picture is {picture.naturalWidth}×{picture.naturalHeight},
              smaller than this size, so it was enlarged and may look soft. A
              smaller size or a bigger original will look sharper.
            </p>
          )}
          <a
            href={thumbnail.url}
            download={thumbnail.name}
            className="mt-4 inline-flex min-h-[46px] items-center rounded-full bg-post0-ink px-6 py-2 text-sm font-semibold text-white hover:opacity-90"
          >
            Download thumbnail
          </a>
        </div>
      )}
    </div>
  );
};
