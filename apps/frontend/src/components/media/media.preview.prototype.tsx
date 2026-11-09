'use client';

/**
 * PROTOTYPE - throwaway code, do not build on it.
 *
 * Question: what should happen when a creator taps a media thumbnail in the
 * Create Post modal (and right after an AI image is generated)?
 *
 * Three structurally different variants, switched by `?variant=A|B|C` on
 * /launches. Without the param nothing changes: the old "Media Settings"
 * pop-up stays the default. Once the param is seen it is kept for the tab
 * (the calendar rewrites the URL), and the floating switcher has an exit.
 *
 *   A  Lightbox     - full-screen viewer, filmstrip, action bar, inline alt text
 *   B  Inline stage - big media cards inside the editor, no pop-up at all
 *   C  Platform fit - see the media cropped the way each selected channel shows it
 *
 * The platform ratio table below would move to each provider in a real build.
 */

import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import clsx from 'clsx';
import { useHotkeys } from 'react-hotkeys-hook';
import { ReactSortable } from 'react-sortablejs';
import { hasExtension } from '@gitroom/helpers/utils/has.extension';
import { useMediaDirectory } from '@gitroom/react/helpers/use.media.directory';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useModals } from '@gitroom/frontend/components/layout/new-modal';
import { useLaunchStore } from '@gitroom/frontend/components/new-launch/store';
import { AiImageModal } from '@gitroom/frontend/components/launches/ai.image';
import { MediaComponentInner } from '@gitroom/frontend/components/launches/helpers/media.settings.component';
import { useUser } from '@gitroom/frontend/components/layout/user.context';

export type ProtoMedia = {
  id: string;
  path: string;
  alt?: string;
  thumbnail?: string;
  thumbnailTimestamp?: number;
};

const VARIANTS = [
  { key: 'A', name: 'Lightbox' },
  { key: 'B', name: 'Inline stage' },
  { key: 'C', name: 'Platform fit' },
];

const STORAGE_KEY = 'post0-media-prototype-variant';

const useVariantStore = create<{
  variant: string | null;
  setVariant: (variant: string | null) => void;
}>((set) => ({
  variant: null,
  setVariant: (variant) => {
    try {
      if (variant) {
        sessionStorage.setItem(STORAGE_KEY, variant);
      } else {
        sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch (e) {}
    const url = new URL(window.location.href);
    if (variant) {
      url.searchParams.set('variant', variant);
    } else {
      url.searchParams.delete('variant');
    }
    window.history.replaceState(window.history.state, '', url.toString());
    set({ variant });
  },
}));

export const useMediaPrototypeVariant = () => {
  const variant = useVariantStore((s) => s.variant);
  useEffect(() => {
    if (useVariantStore.getState().variant) {
      return;
    }
    let initial: string | null = null;
    try {
      initial =
        new URLSearchParams(window.location.search).get('variant') ||
        sessionStorage.getItem(STORAGE_KEY);
    } catch (e) {}
    if (initial && VARIANTS.some((v) => v.key === initial.toUpperCase())) {
      const key = initial.toUpperCase();
      try {
        sessionStorage.setItem(STORAGE_KEY, key);
      } catch (e) {}
      useVariantStore.setState({ variant: key });
    }
  }, []);
  return variant;
};

const isVideo = (path?: string) => hasExtension(path || '', 'mp4');

// ---------------------------------------------------------------------------
// Floating switcher
// ---------------------------------------------------------------------------

export const MediaPrototypeSwitcher: FC = () => {
  const variant = useMediaPrototypeVariant();
  const setVariant = useVariantStore((s) => s.setVariant);
  const index = VARIANTS.findIndex((v) => v.key === variant);

  const go = useCallback(
    (step: number) => {
      const next = (index + step + VARIANTS.length) % VARIANTS.length;
      setVariant(VARIANTS[next].key);
    },
    [index]
  );

  useEffect(() => {
    if (!variant) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.isContentEditable)
      ) {
        return;
      }
      // the lightbox uses the arrows to move between photos
      if (document.querySelector('[data-proto-lightbox]')) {
        return;
      }
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [variant, go]);

  if (!variant || index === -1) {
    return null;
  }

  return (
    <div className="fixed bottom-[20px] left-[50%] -translate-x-[50%] z-[99999] flex items-center gap-[4px] rounded-full bg-[#FFD60A] text-black shadow-[0_8px_30px_rgba(0,0,0,0.45)] px-[6px] py-[6px] text-[13px] font-[600] select-none">
      <button
        type="button"
        onClick={() => go(-1)}
        className="w-[30px] h-[30px] rounded-full hover:bg-black/10"
        aria-label="Previous variant"
      >
        ←
      </button>
      <div className="px-[8px] whitespace-nowrap">
        Prototype {VARIANTS[index].key} ({VARIANTS[index].name})
      </div>
      <button
        type="button"
        onClick={() => go(1)}
        className="w-[30px] h-[30px] rounded-full hover:bg-black/10"
        aria-label="Next variant"
      >
        →
      </button>
      <button
        type="button"
        onClick={() => setVariant(null)}
        className="ms-[4px] px-[10px] h-[30px] rounded-full bg-black/10 hover:bg-black/20 text-[12px]"
      >
        Exit
      </button>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Shared actions (each variant lays them out its own way)
// ---------------------------------------------------------------------------

const useMediaActions = (
  items: ProtoMedia[],
  setItems: (items: ProtoMedia[]) => void
) => {
  const fetch = useFetch();
  const modals = useModals();
  const user = useUser();
  const [busy, setBusy] = useState<string | null>(null);

  const replaceAt = useCallback(
    (index: number, media: Partial<ProtoMedia>) => {
      setItems(
        items.map((p, i) => (i === index ? { ...p, ...media } : p)) as any
      );
    },
    [items, setItems]
  );

  const saveAlt = useCallback(
    async (index: number, alt: string) => {
      const media = items[index];
      if (!media || (media.alt || '') === alt) {
        return;
      }
      replaceAt(index, { alt });
      await fetch('/media/information', {
        method: 'POST',
        body: JSON.stringify({
          id: media.id,
          alt,
          thumbnail: media.thumbnail || '',
          thumbnailTimestamp: media.thumbnailTimestamp || null,
        }),
      });
    },
    [items, replaceAt]
  );

  const remove = useCallback(
    (index: number) => {
      setItems(items.filter((_, i) => i !== index));
    },
    [items, setItems]
  );

  const replace = useCallback(
    async (index: number) => {
      const { MediaBox } = await import(
        '@gitroom/frontend/components/media/media.component'
      );
      modals.openModal({
        title: 'Replace media',
        askClose: false,
        closeOnEscape: true,
        fullScreen: true,
        size: 'calc(100% - 80px)',
        height: 'calc(100% - 80px)',
        children: (close) => (
          <MediaBox
            closeModal={close}
            setMedia={(m: any) => {
              const [first] = m || [];
              if (first) {
                replaceAt(index, {
                  id: first.id,
                  path: first.path,
                  alt: '',
                  thumbnail: undefined,
                  thumbnailTimestamp: undefined,
                });
              }
            }}
          />
        ),
      });
    },
    [replaceAt]
  );

  const canRegenerate = !!user?.tier?.ai;
  const regenerate = useCallback(
    (index: number) => {
      modals.openModal({
        title: 'Regenerate with AI',
        children: (close) => (
          <AiImageModal
            close={close}
            setLoading={(l) => setBusy(l ? items[index]?.id : null)}
            onChange={(image) =>
              replaceAt(index, { id: image.id, path: image.path, alt: '' })
            }
          />
        ),
      });
    },
    [items, replaceAt]
  );

  const videoSettings = useCallback(
    (index: number) => {
      modals.openModal({
        title: 'Video cover',
        size: '720px',
        children: (close) => (
          <MediaComponentInner
            media={items[index] as any}
            onClose={close}
            onSelect={(value: any) => replaceAt(index, value)}
          />
        ),
      });
    },
    [items, replaceAt]
  );

  return {
    busy,
    saveAlt,
    remove,
    replace,
    regenerate,
    canRegenerate,
    videoSettings,
  };
};

const MediaView: FC<{
  media: ProtoMedia;
  className?: string;
  controls?: boolean;
  onSize?: (w: number, h: number) => void;
}> = ({ media, className, controls, onSize }) => {
  const mediaDirectory = useMediaDirectory();
  const src = mediaDirectory.set(media.path);
  if (isVideo(media.path)) {
    return (
      <video
        key={src}
        src={src}
        poster={media.thumbnail || undefined}
        className={className}
        controls={controls}
        muted={!controls}
        playsInline
        loop
        autoPlay={controls}
        onLoadedMetadata={(e) =>
          onSize?.(e.currentTarget.videoWidth, e.currentTarget.videoHeight)
        }
      />
    );
  }
  return (
    <img
      key={src}
      src={src}
      alt={media.alt || ''}
      className={className}
      onLoad={(e) =>
        onSize?.(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)
      }
    />
  );
};

const AltField: FC<{
  value?: string;
  onSave: (alt: string) => void;
  className?: string;
  placeholder?: string;
  inputRef?: React.Ref<HTMLInputElement>;
}> = ({ value, onSave, className, placeholder, inputRef }) => {
  const [alt, setAlt] = useState(value || '');
  const [saved, setSaved] = useState(false);
  useEffect(() => setAlt(value || ''), [value]);
  return (
    <div className="relative w-full">
      <input
        ref={inputRef}
        value={alt}
        onChange={(e) => setAlt(e.target.value)}
        onBlur={() => {
          if ((value || '') !== alt) {
            onSave(alt);
            setSaved(true);
            setTimeout(() => setSaved(false), 1500);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            (e.target as HTMLInputElement).blur();
          }
          e.stopPropagation();
        }}
        placeholder={placeholder || 'Add alt text…'}
        className={clsx('w-full outline-none', className)}
      />
      {saved && (
        <div className="absolute end-[10px] top-[50%] -translate-y-[50%] text-[11px] text-green-400">
          Saved
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Variant A: Lightbox
// ---------------------------------------------------------------------------

const ActionButton: FC<{
  label: string;
  onClick: () => void;
  danger?: boolean;
  icon: React.ReactNode;
}> = ({ label, onClick, danger, icon }) => (
  <button
    type="button"
    onClick={onClick}
    className={clsx(
      'flex flex-col items-center gap-[4px] min-w-[64px] px-[10px] py-[8px] rounded-[12px] text-[11px] font-[500] transition-colors',
      danger
        ? 'text-[#FF6B6B] hover:bg-[#FF6B6B]/10'
        : 'text-white/85 hover:bg-white/10'
    )}
  >
    <span className="text-[18px] leading-none">{icon}</span>
    {label}
  </button>
);

const LightboxVariant: FC<{
  initial: ProtoMedia[];
  startIndex: number;
  commit: (items: ProtoMedia[]) => void;
  close: () => void;
  isNew?: boolean;
}> = ({ initial, startIndex, commit, close, isNew }) => {
  const [items, setLocal] = useState(initial);
  const [index, setIndex] = useState(startIndex);
  const altRef = React.useRef<HTMLInputElement>(null);
  const setItems = useCallback(
    (next: ProtoMedia[]) => {
      setLocal(next);
      commit(next);
      if (!next.length) {
        close();
      } else if (index >= next.length) {
        setIndex(next.length - 1);
      }
    },
    [commit, index]
  );
  const actions = useMediaActions(items, setItems);
  const media = items[index];

  useHotkeys('left', () => setIndex((i) => Math.max(0, i - 1)), [], {
    enableOnFormTags: false,
  });
  useHotkeys(
    'right',
    () => setIndex((i) => Math.min(items.length - 1, i + 1)),
    [items.length],
    { enableOnFormTags: false }
  );

  if (!media) {
    return null;
  }

  return (
    <div
      data-proto-lightbox
      className="fixed inset-0 z-[1] bg-black/95 backdrop-blur-xl flex flex-col text-white animate-fadeIn"
    >
      <div className="h-[64px] shrink-0 flex items-center px-[24px]">
        <div className="flex-1 text-[14px] text-white/60">
          {isNew ? (
            <span className="text-[#C4A8FF] font-[600]">
              ✦ New AI image, added to your post
            </span>
          ) : (
            `${index + 1} of ${items.length}`
          )}
        </div>
        <button
          type="button"
          onClick={close}
          className="px-[16px] h-[36px] rounded-full bg-white/10 hover:bg-white/20 text-[14px] font-[600]"
        >
          Done
        </button>
      </div>

      <div className="flex-1 min-h-0 relative flex items-center justify-center px-[80px]">
        {index > 0 && (
          <button
            type="button"
            onClick={() => setIndex(index - 1)}
            className="absolute start-[20px] w-[44px] h-[44px] rounded-full bg-white/10 hover:bg-white/20 text-[20px]"
          >
            ‹
          </button>
        )}
        <div className="relative max-w-full max-h-full flex items-center justify-center">
          <MediaView
            media={media}
            controls
            className="max-w-full max-h-[calc(100vh-340px)] object-contain rounded-[8px] shadow-[0_30px_80px_rgba(0,0,0,0.6)]"
          />
          {actions.busy === media.id && (
            <div className="absolute inset-0 rounded-[8px] bg-black/60 flex items-center justify-center text-[14px]">
              <div className="animate-spin h-[24px] w-[24px] border-[3px] border-white border-t-transparent rounded-full me-[10px]" />
              Generating a new version…
            </div>
          )}
        </div>
        {index < items.length - 1 && (
          <button
            type="button"
            onClick={() => setIndex(index + 1)}
            className="absolute end-[20px] w-[44px] h-[44px] rounded-full bg-white/10 hover:bg-white/20 text-[20px]"
          >
            ›
          </button>
        )}
      </div>

      <div className="shrink-0 flex flex-col items-center gap-[14px] pb-[84px] pt-[16px]">
        <div className="w-[520px] max-w-[calc(100vw-32px)]">
          <AltField
            inputRef={altRef}
            value={media.alt}
            onSave={(alt) => actions.saveAlt(index, alt)}
            placeholder="Add alt text so everyone can enjoy it…"
            className="h-[40px] px-[14px] rounded-[10px] bg-white/10 text-[14px] text-center placeholder-white/40 focus:bg-white/15"
          />
        </div>
        <div className="flex items-center gap-[4px] rounded-[18px] bg-white/[0.06] px-[6px] py-[4px]">
          <ActionButton
            label="Alt text"
            icon="Aa"
            onClick={() => altRef.current?.focus()}
          />
          <ActionButton
            label="Replace"
            icon="⇄"
            onClick={() => actions.replace(index)}
          />
          {!isVideo(media.path) && actions.canRegenerate && (
            <ActionButton
              label="Regenerate"
              icon="✦"
              onClick={() => actions.regenerate(index)}
            />
          )}
          {isVideo(media.path) && (
            <ActionButton
              label="Cover"
              icon="▣"
              onClick={() => actions.videoSettings(index)}
            />
          )}
          <ActionButton
            label="Remove"
            icon="✕"
            danger
            onClick={() => actions.remove(index)}
          />
        </div>
        {items.length > 1 && (
          <div className="flex gap-[6px]">
            {items.map((p, i) => (
              <button
                type="button"
                key={p.id + i}
                onClick={() => setIndex(i)}
                className={clsx(
                  'w-[48px] h-[48px] rounded-[8px] overflow-hidden transition-all',
                  i === index
                    ? 'ring-2 ring-white scale-105'
                    : 'opacity-50 hover:opacity-90'
                )}
              >
                <MediaView media={p} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Variant C: Platform fit
// ---------------------------------------------------------------------------

type Frame = { label: string; ratio: number; ratioText: string };

// PROTOTYPE: a real build would ask each provider for its ratios
const PLATFORM_FRAMES: Record<string, Frame> = {
  instagram: { label: 'Instagram feed', ratio: 4 / 5, ratioText: '4:5' },
  'instagram-standalone': {
    label: 'Instagram feed',
    ratio: 4 / 5,
    ratioText: '4:5',
  },
  facebook: { label: 'Facebook feed', ratio: 4 / 5, ratioText: '4:5' },
  threads: { label: 'Threads', ratio: 4 / 5, ratioText: '4:5' },
  tiktok: { label: 'TikTok', ratio: 9 / 16, ratioText: '9:16' },
  'tiktok-business': { label: 'TikTok', ratio: 9 / 16, ratioText: '9:16' },
  youtube: { label: 'YouTube Shorts', ratio: 9 / 16, ratioText: '9:16' },
  x: { label: 'X timeline', ratio: 16 / 9, ratioText: '16:9' },
  bluesky: { label: 'Bluesky', ratio: 16 / 9, ratioText: '16:9' },
  linkedin: { label: 'LinkedIn feed', ratio: 1.91, ratioText: '1.91:1' },
  'linkedin-page': { label: 'LinkedIn feed', ratio: 1.91, ratioText: '1.91:1' },
  pinterest: { label: 'Pinterest', ratio: 2 / 3, ratioText: '2:3' },
};

const DEFAULT_FRAMES = ['instagram', 'tiktok', 'x', 'linkedin'];

const cropOf = (mediaRatio: number, frameRatio: number) =>
  Math.round((1 - Math.min(frameRatio / mediaRatio, mediaRatio / frameRatio)) * 100);

const PlatformFitVariant: FC<{
  initial: ProtoMedia[];
  startIndex: number;
  commit: (items: ProtoMedia[]) => void;
  close: () => void;
  isNew?: boolean;
}> = ({ initial, startIndex, commit, close, isNew }) => {
  const [items, setLocal] = useState(initial);
  const [index, setIndex] = useState(startIndex);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const selected = useLaunchStore((s) => s.selectedIntegrations);

  const setItems = useCallback(
    (next: ProtoMedia[]) => {
      setLocal(next);
      commit(next);
      if (!next.length) {
        close();
      } else if (index >= next.length) {
        setIndex(next.length - 1);
      }
    },
    [commit, index]
  );
  const actions = useMediaActions(items, setItems);
  const media = items[index];

  const frames = useMemo(() => {
    const fromPost = selected
      .map((s) => ({
        key: s.integration.identifier,
        name: s.integration.name,
        picture: s.integration.picture,
        frame: PLATFORM_FRAMES[s.integration.identifier],
      }))
      .filter((p) => p.frame);
    if (fromPost.length) {
      return fromPost;
    }
    return DEFAULT_FRAMES.map((key) => ({
      key,
      name: '',
      picture: '',
      frame: PLATFORM_FRAMES[key],
    }));
  }, [selected]);

  const [active, setActive] = useState(0);
  useEffect(() => setSize(null), [media?.path]);

  if (!media) {
    return null;
  }

  const mediaRatio = size ? size.w / size.h : 1;
  const current = frames[Math.min(active, frames.length - 1)];
  const f = current.frame.ratio;
  const frameStyle =
    mediaRatio > f
      ? { height: '100%', width: `${(f / mediaRatio) * 100}%` }
      : { width: '100%', height: `${(mediaRatio / f) * 100}%` };

  return (
    <div className="flex gap-[24px] h-[calc(100vh-280px)] min-h-[480px] text-textColor mobile:flex-col mobile:h-auto">
      <div className="flex-1 min-w-0 flex flex-col gap-[12px]">
        {isNew && (
          <div className="text-[13px] text-[#C4A8FF] font-[600]">
            ✦ Your new AI image. Check how it lands on each channel.
          </div>
        )}
        <div className="flex-1 min-h-0 rounded-[16px] bg-black/40 flex items-center justify-center p-[24px]">
          <div
            className="relative overflow-hidden rounded-[6px] max-w-full max-h-full"
            style={{
              aspectRatio: `${mediaRatio}`,
              height: mediaRatio < 1.2 ? '100%' : undefined,
              width: mediaRatio >= 1.2 ? '100%' : undefined,
            }}
          >
            <MediaView
              media={media}
              controls={false}
              onSize={(w, h) => setSize({ w, h })}
              className="w-full h-full object-cover"
            />
            {size && (
              <div
                className="absolute left-[50%] top-[50%] -translate-x-[50%] -translate-y-[50%] border-2 border-white rounded-[4px] shadow-[0_0_0_9999px_rgba(0,0,0,0.62)] transition-all duration-300"
                style={frameStyle}
              >
                <div className="absolute top-[8px] start-[8px] text-[11px] font-[600] bg-black/70 rounded-full px-[8px] py-[2px]">
                  {current.frame.label} · {current.frame.ratioText}
                </div>
              </div>
            )}
          </div>
        </div>
        {items.length > 1 && (
          <div className="flex gap-[8px]">
            {items.map((p, i) => (
              <button
                type="button"
                key={p.id + i}
                onClick={() => setIndex(i)}
                className={clsx(
                  'w-[56px] h-[56px] rounded-[10px] overflow-hidden',
                  i === index ? 'ring-2 ring-[#612BD3]' : 'opacity-60'
                )}
              >
                <MediaView media={p} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="w-[320px] mobile:w-full shrink-0 flex flex-col gap-[16px]">
        <div className="text-[13px] text-textItemBlur">
          How each channel will show it
        </div>
        <div className="flex flex-col gap-[6px]">
          {frames.map((p, i) => {
            const crop = size ? cropOf(mediaRatio, p.frame.ratio) : null;
            return (
              <button
                type="button"
                key={p.key + i}
                onClick={() => setActive(i)}
                className={clsx(
                  'flex items-center gap-[10px] rounded-[12px] px-[12px] py-[10px] text-start border transition-colors',
                  i === active
                    ? 'border-[#612BD3] bg-[#612BD3]/10'
                    : 'border-newBorder hover:bg-newColColor'
                )}
              >
                <img
                  src={`/icons/platforms/${p.key}.png`}
                  className="w-[24px] h-[24px] rounded-full"
                  alt=""
                />
                <div className="flex-1 min-w-0">
                  <div className="text-[14px] font-[600] truncate">
                    {p.frame.label}
                  </div>
                  <div className="text-[12px] text-textItemBlur truncate">
                    {p.name ? `${p.name} · ` : ''}
                    {p.frame.ratioText}
                  </div>
                </div>
                {crop !== null && (
                  <div
                    className={clsx(
                      'text-[11px] font-[600] rounded-full px-[8px] py-[3px] whitespace-nowrap',
                      crop <= 3
                        ? 'bg-green-500/15 text-green-400'
                        : crop <= 25
                        ? 'bg-yellow-500/15 text-yellow-400'
                        : 'bg-red-500/15 text-red-400'
                    )}
                  >
                    {crop <= 3 ? 'Fits' : `Crops ${crop}%`}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-[6px]">
          <div className="text-[13px] text-textItemBlur">Alt text</div>
          <AltField
            value={media.alt}
            onSave={(alt) => actions.saveAlt(index, alt)}
            placeholder="Describe what's in it…"
            className="h-[40px] px-[12px] rounded-[10px] bg-newColColor border border-newBorder text-[14px]"
          />
        </div>

        <div className="mt-auto grid grid-cols-2 gap-[8px]">
          <button
            type="button"
            onClick={() => actions.replace(index)}
            className="h-[40px] rounded-[10px] bg-newColColor hover:bg-newBgLineColor text-[13px] font-[600]"
          >
            Replace
          </button>
          {!isVideo(media.path) && actions.canRegenerate ? (
            <button
              type="button"
              onClick={() => actions.regenerate(index)}
              className="h-[40px] rounded-[10px] bg-newColColor hover:bg-newBgLineColor text-[13px] font-[600]"
            >
              {actions.busy === media.id ? 'Generating…' : '✦ Regenerate'}
            </button>
          ) : isVideo(media.path) ? (
            <button
              type="button"
              onClick={() => actions.videoSettings(index)}
              className="h-[40px] rounded-[10px] bg-newColColor hover:bg-newBgLineColor text-[13px] font-[600]"
            >
              Cover frame
            </button>
          ) : (
            <div />
          )}
          <button
            type="button"
            onClick={() => actions.remove(index)}
            className="h-[40px] rounded-[10px] text-[#FF6B6B] hover:bg-[#FF6B6B]/10 text-[13px] font-[600]"
          >
            Remove
          </button>
          <button
            type="button"
            onClick={close}
            className="h-[40px] rounded-[10px] bg-btnPrimary text-white text-[13px] font-[600]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

/** Opens variant A or C for one media item. */
export const useOpenMediaPrototype = () => {
  const modals = useModals();
  const variant = useVariantStore((s) => s.variant);
  return useCallback(
    (
      items: ProtoMedia[],
      startIndex: number,
      commit: (items: ProtoMedia[]) => void,
      isNew?: boolean
    ) => {
      if (variant === 'A') {
        modals.openModal({
          removeLayout: true,
          fullScreen: true,
          askClose: false,
          children: (close) => (
            <LightboxVariant
              initial={items}
              startIndex={startIndex}
              commit={commit}
              close={close}
              isNew={isNew}
            />
          ),
        });
        return true;
      }
      if (variant === 'C') {
        modals.openModal({
          title: isNew ? 'Your AI image' : 'Preview on your channels',
          size: '1100px',
          maxSize: 'calc(100vw - 40px)',
          askClose: false,
          children: (close) => (
            <PlatformFitVariant
              initial={items}
              startIndex={startIndex}
              commit={commit}
              close={close}
              isNew={isNew}
            />
          ),
        });
        return true;
      }
      return false;
    },
    [variant]
  );
};

// ---------------------------------------------------------------------------
// Variant B: Inline stage (replaces the thumbnail row, no pop-up)
// ---------------------------------------------------------------------------

export const InlineStageVariant: FC<{
  items: ProtoMedia[];
  commit: (items: ProtoMedia[]) => void;
  highlightId?: string | null;
}> = ({ items, commit, highlightId }) => {
  const actions = useMediaActions(items, commit);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    if (highlightId) {
      setExpanded(highlightId);
    }
  }, [highlightId]);

  const expandedIndex = items.findIndex((p) => p.id === expanded);

  return (
    <div className="flex flex-col gap-[12px] w-full">
      {expandedIndex > -1 && (
        <div className="relative w-full rounded-[14px] bg-black/50 overflow-hidden flex items-center justify-center group">
          <MediaView
            media={items[expandedIndex]}
            controls
            className="max-h-[420px] max-w-full object-contain"
          />
          {highlightId === items[expandedIndex].id && (
            <div className="absolute top-[12px] start-[12px] text-[12px] font-[600] bg-[#612BD3] text-white rounded-full px-[10px] py-[4px]">
              ✦ New AI image
            </div>
          )}
          <button
            type="button"
            onClick={() => setExpanded(null)}
            className="absolute top-[12px] end-[12px] h-[30px] px-[12px] rounded-full bg-black/60 hover:bg-black/80 text-white text-[12px] font-[600]"
          >
            Shrink
          </button>
          {actions.busy === items[expandedIndex].id && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white text-[13px]">
              Generating a new version…
            </div>
          )}
        </div>
      )}
      <ReactSortable
        list={items as any}
        setList={(value) => {
          if (value.map((p) => p.id).join() !== items.map((p) => p.id).join()) {
            commit(value as any);
          }
        }}
        className="flex gap-[12px] overflow-x-auto pb-[4px]"
        animation={200}
        handle=".proto-drag"
      >
        {items.map((media, index) => (
          <div
            key={media.id}
            className={clsx(
              'shrink-0 w-[180px] flex flex-col gap-[6px] rounded-[12px] p-[6px] transition-colors',
              expanded === media.id ? 'bg-[#612BD3]/15' : 'bg-newColColor'
            )}
          >
            <div className="relative h-[180px] rounded-[8px] overflow-hidden bg-black/40 group">
              <div
                className="w-full h-full cursor-zoom-in"
                onClick={() =>
                  setExpanded(expanded === media.id ? null : media.id)
                }
              >
                <MediaView
                  media={media}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="proto-drag absolute top-[6px] start-[6px] h-[24px] px-[8px] rounded-full bg-black/60 text-white text-[11px] cursor-move flex items-center opacity-0 group-hover:opacity-100">
                ⋮⋮ {index + 1}
              </div>
              <div className="absolute bottom-[6px] inset-x-[6px] flex gap-[4px] opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => actions.replace(index)}
                  className="flex-1 h-[26px] rounded-[6px] bg-black/70 hover:bg-black text-white text-[11px]"
                >
                  Replace
                </button>
                {!isVideo(media.path) && actions.canRegenerate && (
                  <button
                    type="button"
                    onClick={() => actions.regenerate(index)}
                    className="flex-1 h-[26px] rounded-[6px] bg-black/70 hover:bg-black text-white text-[11px]"
                  >
                    ✦ Redo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => actions.remove(index)}
                  className="w-[26px] h-[26px] rounded-[6px] bg-black/70 hover:bg-red-600 text-white text-[11px]"
                  aria-label="Remove"
                >
                  ✕
                </button>
              </div>
            </div>
            <AltField
              value={media.alt}
              onSave={(alt) => actions.saveAlt(index, alt)}
              className={clsx(
                'h-[28px] px-[8px] rounded-[6px] bg-transparent text-[12px] border border-transparent hover:border-newBorder focus:border-[#612BD3]',
                !media.alt && 'placeholder-[#FFB020]'
              )}
              placeholder="+ Alt text"
            />
          </div>
        ))}
      </ReactSortable>
    </div>
  );
};
