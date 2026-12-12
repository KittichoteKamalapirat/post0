'use client';

import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import React, {
  FC,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import clsx from 'clsx';
import { useShallow } from 'zustand/react/shallow';
import { useHotkeys } from 'react-hotkeys-hook';
import { hasExtension } from '@post0/helpers/utils/has.extension';
import { useMediaDirectory } from '@post0/react/helpers/use.media.directory';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { useToaster } from '@post0/react/toaster/toaster';
import { useLaunchStore } from '@post0/frontend/components/new-launch/store';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { AiImageModal } from '@post0/frontend/components/launches/ai.image';
import { MediaComponentInner } from '@post0/frontend/components/launches/helpers/media.settings.component';
import type {
  MediaFit,
  MediaFitInput,
} from '@post0/frontend/components/new-launch/providers/high.order.provider';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  TrashIcon,
} from '@post0/frontend/components/ui/icons';

export type ViewerMedia = {
  id: string;
  path: string;
  alt?: string;
  thumbnail?: string;
  thumbnailTimestamp?: number;
};

const STATUS_STYLE: Record<
  MediaFit['status'],
  { dot: string; chip: string; label: [string, string] }
> = {
  fits: {
    dot: 'bg-green-400',
    chip: 'bg-green-500/15 text-green-400',
    label: ['media_fit_fits', 'Shown in full'],
  },
  info: {
    dot: 'bg-blue-400',
    chip: 'bg-blue-500/15 text-blue-400',
    label: ['media_fit_info', 'Different format'],
  },
  cropped: {
    dot: 'bg-yellow-400',
    chip: 'bg-yellow-500/15 text-yellow-400',
    label: ['media_fit_cropped', 'Cropped in feed'],
  },
  bars: {
    dot: 'bg-yellow-400',
    chip: 'bg-yellow-500/15 text-yellow-400',
    label: ['media_fit_bars', 'Bars added'],
  },
  rejected: {
    dot: 'bg-red-400',
    chip: 'bg-red-500/15 text-red-400',
    label: ['media_fit_rejected', 'Will fail'],
  },
};

type MediaFitFn = (
  media: MediaFitInput,
  total: number,
  settings: any
) => MediaFit;

const isVideo = (path?: string) => hasExtension(path || '', 'mp4');

/** The channels of the post being edited that can say how they show media. */
const useMediaFitChannels = (enabled: boolean) => {
  const { selectedIntegrations, current } = useLaunchStore(
    useShallow((state) => ({
      selectedIntegrations: state.selectedIntegrations,
      current: state.current,
    }))
  );
  const [providers, setProviders] = useState<
    Array<{ identifier: string; mediaFit?: MediaFitFn }>
  >([]);

  // loaded on demand: the providers import the media component, which
  // imports this file
  useEffect(() => {
    if (!enabled) {
      return;
    }
    let active = true;
    Promise.all([
      import(
        '@post0/frontend/components/new-launch/providers/show.all.providers'
      ),
      import(
        '@post0/frontend/components/new-launch/providers/high.order.provider'
      ),
    ]).then(([{ Providers }, { getProviderSettingsMeta }]) => {
      if (active) {
        setProviders(
          Providers.map((p) => ({
            identifier: p.identifier,
            mediaFit: getProviderSettingsMeta(p.component)?.mediaFit,
          }))
        );
      }
    });
    return () => {
      active = false;
    };
  }, [enabled]);

  return useMemo(
    () =>
      selectedIntegrations
        .filter((p) => current === 'global' || p.integration.id === current)
        .map((p) => ({
          integration: p.integration,
          settings: p.settings,
          mediaFit: providers.find(
            ({ identifier }) => identifier === p.integration.identifier
          )?.mediaFit,
        }))
        .filter((p) => !!p.mediaFit),
    [selectedIntegrations, current, providers]
  );
};

const MediaFitTile: FC<{
  src: string;
  media: ViewerMedia;
  fit: MediaFit;
  ratio: number;
}> = ({ src, media, fit, ratio }) => {
  const t = useT();
  return (
    <div
      className="relative bg-black rounded-[8px] overflow-hidden border border-dashed border-white/50 h-[calc(100vh-480px)] min-h-[160px] max-w-full"
      style={{ aspectRatio: `${fit.frame || ratio}` }}
    >
      {isVideo(media.path) ? (
        <video
          src={src}
          muted
          autoPlay
          loop
          playsInline
          className={clsx(
            'absolute inset-0 w-full h-full',
            fit.status === 'bars' ? 'object-contain' : 'object-cover'
          )}
        />
      ) : (
        <img
          src={src}
          alt={media.alt || ''}
          className={clsx(
            'absolute inset-0 w-full h-full',
            fit.status === 'bars' ? 'object-contain' : 'object-cover'
          )}
        />
      )}
      {fit.status === 'rejected' && (
        <div className="absolute inset-0 bg-red-900/75 flex flex-col items-center justify-center gap-[6px] text-center p-[16px] text-[13px]">
          <div className="text-[16px] font-[600]">
            {t('media_fit_rejected', 'Will fail')}
          </div>
          {fit.message}
        </div>
      )}
    </div>
  );
};

const ViewerAction: FC<{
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
        ? 'text-red-400 hover:bg-red-400/10'
        : 'text-white/85 hover:bg-white/10'
    )}
  >
    <span className="h-[18px] flex items-center text-[16px] leading-none">
      {icon}
    </span>
    {label}
  </button>
);

export const MediaViewer: FC<{
  initial: ViewerMedia[];
  startIndex: number;
  isNew?: boolean;
  channelCheck?: boolean;
  onChange: (media: ViewerMedia[]) => void;
  close: () => void;
}> = ({ initial, startIndex, isNew, channelCheck, onChange, close }) => {
  const t = useT();
  const fetch = useFetch();
  const modals = useModals();
  const user = useUser();
  const mediaDirectory = useMediaDirectory();
  const toaster = useToaster();
  const channels = useMediaFitChannels(!!channelCheck);

  const [items, setItems] = useState(initial);
  const [index, setIndex] = useState(startIndex);
  const [showNew, setShowNew] = useState(!!isNew);
  const [picked, setPicked] = useState<string | null>(null);
  const [size, setSize] = useState<MediaFitInput | null>(null);
  const [busy, setBusy] = useState(false);
  const [alt, setAlt] = useState('');
  // a modal (library, AI, cover) is open on top of the viewer
  const [childOpen, setChildOpen] = useState(false);
  const altRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  // modals and requests finish later, so they read the latest list from here
  const itemsRef = useRef(initial);

  const media = items[Math.min(index, items.length - 1)];
  const src = media ? mediaDirectory.set(media.path) : '';

  useEffect(() => {
    setSize(null);
    setAlt(media?.alt || '');
  }, [media?.path, media?.id]);

  useEffect(() => {
    if (picked) {
      videoRef.current?.pause();
    }
  }, [picked]);

  const update = useCallback(
    (next: ViewerMedia[]) => {
      itemsRef.current = next;
      setItems(next);
      onChange(next);
      if (!next.length) {
        close();
        return;
      }
      setIndex((i) => Math.min(i, next.length - 1));
    },
    [onChange, close]
  );

  const replaceById = useCallback(
    (id: string, value: Partial<ViewerMedia>) => {
      update(
        itemsRef.current.map((p) => (p.id === id ? { ...p, ...value } : p))
      );
    },
    [update]
  );

  const go = useCallback(
    (step: number) => {
      setShowNew(false);
      setIndex((i) => Math.max(0, Math.min(items.length - 1, i + step)));
    },
    [items.length]
  );

  useHotkeys('left', () => go(-1), { enabled: !childOpen }, [go, childOpen]);
  useHotkeys('right', () => go(1), { enabled: !childOpen }, [go, childOpen]);

  const openChild = useCallback(
    (params: Parameters<typeof modals.openModal>[0]) => {
      setChildOpen(true);
      modals.openModal({ ...params, onClose: () => setChildOpen(false) });
    },
    [modals]
  );

  const saveAlt = useCallback(async () => {
    if (!media || (media.alt || '') === alt) {
      return;
    }
    try {
      const saved = await (
        await fetch('/media/information', {
          method: 'POST',
          body: JSON.stringify({
            id: media.id,
            alt,
            thumbnail: media.thumbnail || '',
            thumbnailTimestamp: media.thumbnailTimestamp || null,
          }),
        })
      ).json();
      replaceById(media.id, { ...saved, alt });
    } catch (e) {
      toaster.show(
        t('alt_text_not_saved', 'Could not save the alt text, try again'),
        'warning'
      );
    }
  }, [media, alt, replaceById, t]);

  const replace = useCallback(async () => {
    if (!media) {
      return;
    }
    const id = media.id;
    // loaded on demand, media.component imports this file
    const { MediaBox } = await import(
      '@post0/frontend/components/media/media.component'
    );
    openChild({
      title: t('media_library', 'Media Library'),
      askClose: false,
      closeOnEscape: true,
      fullScreen: true,
      size: 'calc(100% - 80px)',
      height: 'calc(100% - 80px)',
      children: (closeLibrary) => (
        <MediaBox
          closeModal={closeLibrary}
          setMedia={(m: any) => {
            const [first] = m || [];
            if (first) {
              replaceById(id, {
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
  }, [media, openChild, replaceById, t]);

  const regenerate = useCallback(() => {
    if (!media) {
      return;
    }
    const id = media.id;
    openChild({
      title: t('generate_ai_image', 'Generate AI Image'),
      children: (closeAi) => (
        <AiImageModal
          close={closeAi}
          setLoading={setBusy}
          onChange={(image) =>
            replaceById(id, { id: image.id, path: image.path, alt: '' })
          }
        />
      ),
    });
  }, [media, openChild, replaceById, t]);

  const videoCover = useCallback(() => {
    if (!media) {
      return;
    }
    openChild({
      title: t('media_settings', 'Media Settings'),
      size: '720px',
      children: (closeSettings) => (
        <MediaComponentInner
          media={media as any}
          onClose={closeSettings}
          onSelect={(value: any) => replaceById(media.id, value)}
        />
      ),
    });
  }, [media, openChild, replaceById, t]);

  const fits = useMemo(
    () =>
      size
        ? channels.map((p) => ({
            ...p,
            fit: p.mediaFit!(size, items.length, p.settings || {}),
          }))
        : [],
    [size, channels, items.length]
  );

  const pickedFit = fits.find((p) => p.integration.id === picked);
  const issues = fits.filter(
    (p) => p.fit.status !== 'fits' && p.fit.status !== 'info'
  );

  if (!media) {
    return null;
  }

  const video = isVideo(media.path);

  return (
    <div className="fixed inset-0 bg-black/95 backdrop-blur-xl flex flex-col text-white animate-fadeIn">
      <div className="h-[64px] shrink-0 flex items-center px-[24px]">
        <div
          className={clsx(
            'flex-1 text-[14px]',
            showNew ? 'text-purple-300 font-[600]' : 'text-white/60'
          )}
        >
          {showNew
            ? t('new_ai_image_added', 'New AI image, added to your post')
            : `${index + 1} / ${items.length}`}
        </div>
        <button
          type="button"
          onClick={close}
          className="px-[16px] h-[36px] rounded-full bg-white/10 hover:bg-white/20 text-[14px] font-[600]"
        >
          {t('done', 'Done')}
        </button>
      </div>

      <div className="flex-1 min-h-0 relative flex items-center justify-center px-[80px] mobile:px-[12px]">
        {index > 0 && (
          <button
            type="button"
            onClick={() => go(-1)}
            className="absolute start-[20px] w-[44px] h-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center mobile:hidden"
          >
            <ChevronLeftIcon />
          </button>
        )}
        <div className="relative max-w-full max-h-full flex items-center justify-center">
          {/* always mounted, so the size is known while a channel is picked */}
          {video ? (
            <video
              ref={videoRef}
              key={src}
              src={src}
              poster={media.thumbnail || undefined}
              controls
              autoPlay
              playsInline
              onLoadedMetadata={(e) =>
                setSize({
                  width: e.currentTarget.videoWidth,
                  height: e.currentTarget.videoHeight,
                  video: true,
                  duration: e.currentTarget.duration,
                })
              }
              className={clsx(
                'max-w-full object-contain rounded-[8px]',
                channels.length
                  ? 'max-h-[calc(100vh-480px)]'
                  : 'max-h-[calc(100vh-330px)]',
                pickedFit && 'hidden'
              )}
            />
          ) : (
            <img
              key={src}
              src={src}
              alt={media.alt || ''}
              onLoad={(e) =>
                setSize({
                  width: e.currentTarget.naturalWidth,
                  height: e.currentTarget.naturalHeight,
                  video: false,
                })
              }
              className={clsx(
                'max-w-full object-contain rounded-[8px]',
                channels.length
                  ? 'max-h-[calc(100vh-480px)]'
                  : 'max-h-[calc(100vh-330px)]',
                pickedFit && 'hidden'
              )}
            />
          )}
          {pickedFit && size && (
            <MediaFitTile
              src={src}
              media={media}
              fit={pickedFit.fit}
              ratio={size.width / size.height}
            />
          )}
          {busy && (
            <div className="absolute inset-0 rounded-[8px] bg-black/60 flex items-center justify-center gap-[10px] text-[14px]">
              <div className="animate-spin h-[24px] w-[24px] border-[3px] border-white border-t-transparent rounded-full" />
              {t('generating', 'Generating…')}
            </div>
          )}
        </div>
        {index < items.length - 1 && (
          <button
            type="button"
            onClick={() => go(1)}
            className="absolute end-[20px] w-[44px] h-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center mobile:hidden"
          >
            <ChevronRightIcon />
          </button>
        )}
      </div>

      <div className="shrink-0 flex flex-col items-center gap-[12px] pb-[24px] pt-[16px] px-[16px]">
        {!!fits.length && (
          <>
            <div className="flex gap-[6px] flex-wrap justify-center max-w-[720px]">
              <button
                type="button"
                onClick={() => setPicked(null)}
                className={clsx(
                  'h-[32px] px-[12px] rounded-full text-[12px]',
                  !pickedFit
                    ? 'bg-white/20 outline outline-1 outline-white/60'
                    : 'bg-white/[0.08]'
                )}
              >
                {t('original', 'Original')}
              </button>
              {fits.map((p) => (
                <button
                  type="button"
                  key={p.integration.id}
                  onClick={() => setPicked(p.integration.id)}
                  className={clsx(
                    'h-[32px] ps-[4px] pe-[10px] rounded-full text-[12px] flex items-center gap-[6px]',
                    picked === p.integration.id
                      ? 'bg-white/20 outline outline-1 outline-white/60'
                      : 'bg-white/[0.08]'
                  )}
                >
                  <PlatformIcon
                    identifier={p.integration.identifier}
                    size={20}
                    tileClassName="rounded-full"
                  />
                  <span className="max-w-[120px] truncate">
                    {p.integration.name}
                  </span>
                  <span
                    className={clsx(
                      'w-[8px] h-[8px] rounded-full',
                      STATUS_STYLE[p.fit.status].dot
                    )}
                  />
                </button>
              ))}
            </div>
            <div className="text-[13px] text-center max-w-[560px] leading-[1.45]">
              {pickedFit ? (
                <>
                  <span
                    className={clsx(
                      'text-[11px] font-[600] rounded-full px-[8px] py-[2px] me-[6px]',
                      STATUS_STYLE[pickedFit.fit.status].chip
                    )}
                  >
                    {t(...STATUS_STYLE[pickedFit.fit.status].label)}
                  </span>
                  {pickedFit.fit.message}
                </>
              ) : issues.length ? (
                t(
                  'media_fit_issues',
                  '{{issues}} of {{total}} channels show this differently. Tap a channel to see how.',
                  { issues: issues.length, total: fits.length }
                )
              ) : (
                t('media_fit_all_good', 'Looks right on every channel.')
              )}
            </div>
          </>
        )}
        <input
          ref={altRef}
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
          onBlur={saveAlt}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              altRef.current?.blur();
            }
            e.stopPropagation();
          }}
          placeholder={t(
            'add_alt_text',
            'Add alt text so everyone can enjoy it…'
          )}
          className="w-[520px] max-w-full h-[40px] px-[14px] rounded-[10px] bg-white/10 text-[14px] text-center outline-none placeholder-white/40 focus:bg-white/15"
        />
        <div className="flex items-center gap-[4px] rounded-[18px] bg-white/[0.06] px-[6px] py-[4px]">
          <ViewerAction
            label={t('alt_text', 'Alt text')}
            icon="Aa"
            onClick={() => altRef.current?.focus()}
          />
          <ViewerAction
            label={t('replace', 'Replace')}
            icon="⇄"
            onClick={replace}
          />
          {!video && !!user?.tier?.ai && (
            <ViewerAction
              label={t('regenerate', 'Regenerate')}
              icon="✦"
              onClick={regenerate}
            />
          )}
          {video && (
            <ViewerAction
              label={t('cover', 'Cover')}
              icon="▣"
              onClick={videoCover}
            />
          )}
          <ViewerAction
            label={t('remove', 'Remove')}
            icon={<TrashIcon />}
            danger
            onClick={() =>
              update(itemsRef.current.filter((p) => p.id !== media.id))
            }
          />
        </div>
        {items.length > 1 && (
          <div className="flex gap-[6px]">
            {items.map((p, i) => (
              <button
                type="button"
                key={p.id + i}
                onClick={() => {
                  setShowNew(false);
                  setIndex(i);
                }}
                className={clsx(
                  'w-[48px] h-[48px] rounded-[8px] overflow-hidden transition-all',
                  i === index
                    ? 'ring-2 ring-white'
                    : 'opacity-50 hover:opacity-90'
                )}
              >
                {isVideo(p.path) ? (
                  <video
                    src={mediaDirectory.set(p.path)}
                    muted
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={mediaDirectory.set(p.path)}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/** Opens the full-screen media viewer on one item of a media list. */
export const useOpenMediaViewer = () => {
  const modals = useModals();
  return useCallback(
    (params: {
      media: ViewerMedia[];
      index: number;
      isNew?: boolean;
      channelCheck?: boolean;
      onChange: (media: ViewerMedia[]) => void;
    }) => {
      modals.openModal({
        removeLayout: true,
        fullScreen: true,
        askClose: false,
        children: (close) => (
          <MediaViewer
            initial={params.media}
            startIndex={params.index}
            isNew={params.isNew}
            channelCheck={params.channelCheck}
            onChange={params.onChange}
            close={close}
          />
        ),
      });
    },
    []
  );
};
