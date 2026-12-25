'use client';

import { GroupPicks } from '../launches/channel-groups';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import React, {
  FC,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import clsx from 'clsx';
import dayjs from 'dayjs';
import useSWR from 'swr';
import { capitalize } from 'lodash';
import { useShallow } from 'zustand/react/shallow';
import { useClickOutside } from '@mantine/hooks';
import { Integrations } from '@post0/frontend/components/launches/calendar.context';
import {
  EditingChannelContext,
  useLaunchStore,
} from '@post0/frontend/components/new-launch/store';
import { useExistingData } from '@post0/frontend/components/launches/helpers/use.existing.data';
import { Providers } from '@post0/frontend/components/new-launch/providers/show.all.providers';
import {
  ChannelBrief,
  getProviderSettingsMeta,
  MediaInfo,
} from '@post0/frontend/components/new-launch/providers/high.order.provider';
import { useAvailableIntegrations } from '@post0/frontend/components/new-launch/picks.socials.component';
import { ChannelAvatar } from '@post0/frontend/components/ui/channel.avatar.component';
import { EditorWrapper } from '@post0/frontend/components/new-launch/editor';
import type { FollowUpPolicy } from '@post0/frontend/components/new-launch/providers/follow-up-policy';
import {
  formatVideoDuration,
  readMediaInfo,
} from '@post0/frontend/components/new-launch/video-duration';
import {
  mediaLibrarySize,
  MediaBox,
} from '@post0/frontend/components/media/media.component';
import { useUppyUploader } from '@post0/frontend/components/media/new.uploader';
import { DropFiles } from '@post0/frontend/components/layout/drop.files';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { useMediaDirectory } from '@post0/react/helpers/use.media.directory';
import { hasExtension } from '@post0/helpers/utils/has.extension';
import { VideoFrame } from '@post0/react/helpers/video.frame';
import { MediaComponentInner } from '@post0/frontend/components/launches/helpers/media.settings.component';
import { DatePickerPanel } from '@post0/frontend/components/launches/helpers/date.picker';
import {
  getRepeatList,
  RepeatComponent,
} from '@post0/frontend/components/launches/repeat.component';
import { TagsComponent } from '@post0/frontend/components/launches/tags.component';
import { SparkleIcon } from '@post0/frontend/components/ui/icons';
import {
  getTimezone,
  newDayjs,
} from '@post0/frontend/components/layout/set.timezone';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { stripHtmlValidation } from '@post0/helpers/utils/strip.html.validation';
import { countLength } from '@post0/helpers/utils/count.length';

type Media = { id: string; path: string; thumbnail?: string };
export const NO_MEDIA: Media[] = [];

export const isVideo = (path?: string) => hasExtension(path || '', 'mp4');

export const captionText = (content?: string) =>
  stripHtmlValidation('normal', content || '', true).trim();

// the length a channel counts, like the editor's counter: X weighs emoji and
// links, Threads counts bytes
export const captionLength = (identifier: string, content?: string) =>
  countLength(identifier, stripHtmlValidation('normal', content || '', true));

// what steps 1 and 3 edit: the shared post, or the own post of the channel
// an existing post was opened from
export const useMainValues = () =>
  useLaunchStore(
    useShallow((s) => {
      const internal = s.internal.find((p) => p.integration.id === s.current);
      return {
        values: internal ? internal.integrationValue : s.global,
        channel: internal ? s.current : null,
      };
    })
  );

// sizes and lengths are read once per file and shared by every step
export const useMediaInfo = (media: Media[]): MediaInfo[] => {
  const mediaDirectory = useMediaDirectory();
  const { data } = useSWR(
    media.length ? ['media-info', ...media.map((p) => p.path)] : null,
    () =>
      Promise.all(
        media.map(async (m) => {
          const video = isVideo(m.path);
          try {
            return {
              video,
              ...(await readMediaInfo(mediaDirectory.set(m.path), video)),
            };
          } catch (e) {
            return { video };
          }
        })
      ),
    { revalidateOnFocus: false }
  );

  const fallback = useMemo(
    () => media.map((m) => ({ video: isVideo(m.path) })),
    [media]
  );
  return data || fallback;
};

const providerMeta = (identifier: string) =>
  getProviderSettingsMeta(
    Providers.find((p) => p.identifier === identifier)?.component
  );

const fieldWords = (field: string) =>
  field
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .toLowerCase();

// what each missing setting is called: the provider's name for it, or its
// field name in words. Settings that share a name count once.
const missingNames = (
  missing: string[],
  fieldLabels?: Record<string, string>
) =>
  Array.from(
    new Set(missing.map((f) => fieldLabels?.[f] || `a ${fieldWords(f)}`))
  );

// "needs a board", "needs a title and a board", "needs a, b and c"
// "needs a board" when fields are empty, otherwise a value is not accepted
export const needsText = (
  missing: string[],
  settings: Record<string, any>,
  fieldLabels?: Record<string, string>
) => {
  if (!missing.every((f) => settings[f] === undefined || settings[f] === '')) {
    return 'has a setting to fix';
  }
  const names = missingNames(missing, fieldLabels);
  return `needs ${
    names.length > 1
      ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
      : names[0]
  }`;
};

// The row header has room for a few words only: name the one missing setting,
// or count them. The open row lists the fields themselves.
const rowStatusText = (
  missing: string[],
  settings: Record<string, any>,
  fieldLabels?: Record<string, string>
) =>
  missingNames(missing, fieldLabels).length === 1
    ? needsText(missing, settings, fieldLabels)
    : `needs ${missingNames(missing, fieldLabels).length} settings`;

export interface ComposerChannel {
  integration: Integrations;
  brief: ChannelBrief;
  missing: string[];
  edited: boolean;
  caption: string;
  media: Media[];
  info: MediaInfo[];
  settings: Record<string, any>;
  fieldLabels?: Record<string, string>;
}

// everything the composer shows about one selected channel
export const useComposerChannel = (id: string): ComposerChannel | null => {
  const { integration, state, internal, global, current } = useLaunchStore(
    useShallow((s) => ({
      integration: s.selectedIntegrations.find((p) => p.integration.id === id)
        ?.integration,
      state: s.channelState[id],
      internal: s.internal.find((p) => p.integration.id === id),
      global: s.global,
      current: s.current,
    }))
  );
  const own = internal?.integrationValue?.[0];
  const media = (own || global[0])?.media || NO_MEDIA;
  const info = useMediaInfo(media);

  return useMemo(() => {
    if (!integration) {
      return null;
    }
    const settings = state?.settings || {};
    const meta = providerMeta(integration.identifier);
    const brief = meta?.describe?.({
      settings,
      media: info,
    }) || { format: 'Post', caption: 'Your caption is the post.' };
    const caption = captionText(own?.content ?? global[0]?.content);

    return {
      integration,
      brief,
      settings,
      fieldLabels: meta?.fieldLabels,
      missing: state?.missing || [],
      edited:
        !!internal &&
        current === 'global' &&
        internal.integrationValue.some(
          (p, i) => p.content !== global[i]?.content
        ),
      caption,
      media,
      info,
    };
  }, [integration, state, internal, global, current, info]);
};

export const Section: FC<{
  n: number;
  title: ReactNode;
  note?: ReactNode;
  // stays on phones, where the note is hidden
  aside?: ReactNode;
  children: ReactNode;
}> = ({ n, title, note, aside, children }) => (
  <section className="bg-white border border-post0-hair rounded-[24px] px-[20px] py-[18px] mobile:px-[14px] mobile:py-[16px] mobile:rounded-[20px]">
    <h4 className="flex items-center gap-[10px] text-[14px] font-[600] mb-[14px]">
      <span className="w-[22px] h-[22px] shrink-0 rounded-full bg-post0-ink text-white flex items-center justify-center text-[11px]">
        {n}
      </span>
      {title}
      {note && (
        <small className="ms-auto font-[400] text-[12px] text-post0-muted text-end mobile:hidden">
          {note}
        </small>
      )}
      {aside && <div className="mobile:ms-auto">{aside}</div>}
    </h4>
    {children}
  </section>
);

export const Chip: FC<{
  on?: boolean;
  agent?: boolean;
  onClick?: () => void;
  children: ReactNode;
}> = ({ on, agent, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    className={clsx(
      'inline-flex shrink-0 items-center gap-[6px] h-[36px] px-[14px] rounded-full border text-[13px] font-[500] whitespace-nowrap transition-colors mobile:h-[40px]',
      on
        ? 'bg-post0-ink border-post0-ink text-white'
        : agent
        ? 'bg-post0-tint border-transparent text-post0-ink'
        : 'bg-white border-post0-line text-post0-ink hover:bg-post0-hover'
    )}
  >
    {agent && <SparkleIcon size={16} />}
    {children}
  </button>
);

// QuickTime is what an iPhone records, the uploader checks if it can take it
export const MEDIA_ACCEPT = 'image/*,video/mp4,video/quicktime';

export const uploadingLabel = (label: string, progress: number) =>
  progress > 0 && progress < 100 ? `${label} ${progress}%` : label;

// uploads dropped or picked files straight into the post
export const useMediaUpload = (onUploaded: (media: Media[]) => void) => {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const uppy = useUppyUploader({
    allowedFileTypes: 'image/*,video/mp4',
    onUploadSuccess: (arr: Media[]) => onUploaded(arr),
    onStart: () => setUploading(true),
    onEnd: () => setUploading(false),
  });
  useEffect(() => {
    uppy.on('progress', setProgress);
    return () => {
      uppy.off('progress', setProgress);
    };
  }, [uppy]);
  const add = useCallback(
    (files: File[]) => {
      // closing the file picker without a choice can report no files
      if (!files.length) {
        return;
      }
      setProgress(0);
      setUploading(true);
      // @ts-ignore
      uppy.addFiles(files);
    },
    [uppy]
  );
  return { add, uploading, progress };
};

export const useOpenMediaLibrary = () => {
  const modals = useModals();
  const t = useT();
  return useCallback(
    (onPick: (media: Media[]) => void) =>
      modals.openModal({
        title: t('media_library', 'Media Library'),
        askClose: false,
        closeOnEscape: true,
        fullScreen: true,
        size: mediaLibrarySize(),
        height: mediaLibrarySize(),
        children: (close) => <MediaBox setMedia={onPick} closeModal={close} />,
      }),
    [modals, t]
  );
};

const shape = (info: MediaInfo) => {
  if (!info.width || !info.height) {
    return '';
  }
  const ratio = info.width / info.height;
  return ratio < 0.8
    ? 'vertical 9:16'
    : ratio > 1.25
    ? 'horizontal 16:9'
    : 'square';
};

export const mediaFacts = (info?: MediaInfo) =>
  [
    info?.duration !== undefined && formatVideoDuration(info.duration),
    info?.width && `${info.width} × ${info.height}`,
    info && shape(info),
  ]
    .filter(Boolean)
    .join(' · ');

const MediaTile: FC<{ media: Media; info?: MediaInfo; small?: boolean }> = ({
  media,
  info,
  small,
}) => {
  const mediaDirectory = useMediaDirectory();
  return (
    <div
      className={clsx(
        'relative shrink-0 aspect-[9/16] rounded-[12px] overflow-hidden bg-post0-fill',
        small ? 'w-[64px]' : 'w-[96px]'
      )}
    >
      {isVideo(media.path) ? (
        <VideoFrame url={mediaDirectory.set(media.path)} />
      ) : (
        <img
          src={mediaDirectory.set(media.path)}
          className="w-full h-full object-cover"
          alt=""
        />
      )}
      {info?.duration !== undefined && (
        <span className="absolute end-[6px] bottom-[6px] bg-black/50 text-white text-[10px] font-[600] px-[5px] rounded-full">
          {formatVideoDuration(info.duration)}
        </span>
      )}
    </div>
  );
};

export const MediaStep: FC<{ n: number }> = ({ n }) => {
  const t = useT();
  const modals = useModals();
  const { values, channel } = useMainValues();
  const media = values[0]?.media || NO_MEDIA;
  const { setGlobalValueMedia, setInternalValueMedia, locked } = useLaunchStore(
    useShallow((s) => ({
      setGlobalValueMedia: s.setGlobalValueMedia,
      setInternalValueMedia: s.setInternalValueMedia,
      locked: s.locked,
    }))
  );
  const info = useMediaInfo(media);
  const openLibrary = useOpenMediaLibrary();
  const setMedia = useCallback(
    (list: Media[]) =>
      channel
        ? setInternalValueMedia(channel, 0, list)
        : setGlobalValueMedia(0, list),
    [channel]
  );
  // uploads finish later, so they add to the media as it is then
  const latest = useRef(media);
  latest.current = media;
  const setLatestMedia = useRef(setMedia);
  setLatestMedia.current = setMedia;
  const append = useCallback(
    (added: Media[]) => setLatestMedia.current([...latest.current, ...added]),
    []
  );
  const { add, uploading, progress } = useMediaUpload(append);
  const input = useRef<HTMLInputElement>(null);
  const first = media[0];

  // the cover frame of a video, the alt text of a photo
  const mediaSettings = useCallback(
    (item: Media) => {
      modals.openModal({
        title: t('media_settings', 'Media Settings'),
        children: (close) => (
          <MediaComponentInner
            media={item as any}
            onClose={close}
            onSelect={(value: any) =>
              setMedia(
                latest.current.map((p) =>
                  p.id === item.id ? { ...p, ...value } : p
                )
              )
            }
          />
        ),
      });
    },
    [setMedia]
  );

  const title = !first
    ? t('media', 'Media')
    : media.length > 1
    ? t('carousel', 'Carousel')
    : isVideo(first.path)
    ? t('video', 'Video')
    : t('photo', 'Photo');

  return (
    <Section
      n={n}
      title={title}
      note={
        first
          ? t('drop_more_to_make_a_carousel', 'Drop more to make a carousel')
          : t('optional_for_text_posts', 'Optional for text posts')
      }
    >
      <input
        ref={input}
        type="file"
        multiple
        className="hidden"
        accept={MEDIA_ACCEPT}
        onChange={(e) => {
          add(Array.from(e.target.files || []));
          e.target.value = '';
        }}
      />
      <DropFiles disabled={uploading || locked} onDrop={add}>
        <div className="flex gap-[12px] items-stretch mobile:flex-wrap">
          {media.length === 1 && (
            <>
              <MediaTile media={first} info={info[0]} />
              <div className="flex-1 min-w-0 flex flex-col justify-center gap-[6px]">
                <b className="font-[600] truncate">
                  {first.path.split('/').pop()}
                </b>
                <span className="text-[12.5px] text-post0-muted">
                  {mediaFacts(info[0])}
                </span>
                <div className="flex gap-[14px] mt-[6px] text-[12.5px] font-[500]">
                  <button type="button" onClick={() => mediaSettings(first)}>
                    {isVideo(first.path)
                      ? t('cover_frame', 'Cover frame')
                      : t('alt_text', 'Alt text')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openLibrary((picked) => setMedia(picked.slice(0, 1)))
                    }
                  >
                    {t('replace', 'Replace')}
                  </button>
                  <button
                    type="button"
                    className="text-post0-muted"
                    onClick={() => setMedia([])}
                  >
                    {t('remove', 'Remove')}
                  </button>
                </div>
              </div>
            </>
          )}
          {media.length > 1 && (
            <div className="flex-1 min-w-0 flex gap-[10px] overflow-x-auto">
              {media.map((m, index) => (
                <div key={m.id} className="relative group">
                  <button
                    type="button"
                    aria-label={t('media_settings', 'Media Settings')}
                    onClick={() => mediaSettings(m)}
                  >
                    <MediaTile media={m} info={info[index]} />
                  </button>
                  <button
                    type="button"
                    aria-label={t('remove', 'Remove')}
                    onClick={() =>
                      setMedia(media.filter((_, i) => i !== index))
                    }
                    className="absolute top-[6px] end-[6px] w-[20px] h-[20px] rounded-full bg-white/90 text-post0-ink text-[12px] leading-none flex items-center justify-center"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() =>
              first ? openLibrary(append) : input.current?.click()
            }
            className={clsx(
              'border-[1.5px] border-dashed border-post0-hair-strong rounded-[12px] text-post0-muted text-[11.5px] p-[8px] flex flex-col items-center justify-center gap-[4px] hover:bg-post0-hover',
              first
                ? 'w-[96px] mobile:w-full mobile:h-[44px]'
                : 'flex-1 h-[120px]'
            )}
          >
            {uploading ? (
              uploadingLabel(t('uploading', 'Uploading…'), progress)
            ) : first ? (
              `+ ${t('add_media', 'Add media')}`
            ) : (
              <>
                <span className="mobile:hidden">
                  {t(
                    'drop_a_video_or_photos_or_click',
                    'Drop a video or photos, or click to browse'
                  )}
                </span>
                <span className="hidden mobile:inline">
                  {t('choose_a_video_or_photos', 'Choose a video or photos')}
                </span>
              </>
            )}
          </button>
          {!first && (
            <button
              type="button"
              onClick={() => openLibrary(append)}
              className="w-[120px] border border-post0-line rounded-[12px] text-[12.5px] font-[500] hover:bg-post0-hover mobile:w-full mobile:h-[44px]"
            >
              {t('from_media_library', 'From media library')}
            </button>
          )}
        </div>
      </DropFiles>
    </Section>
  );
};

const LAST_CHANNELS = 'post0:last-channels';

export const readLastChannels = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(LAST_CHANNELS) || '[]');
  } catch (e) {
    return [];
  }
};

export const saveLastChannels = (ids: string[]) => {
  try {
    localStorage.setItem(LAST_CHANNELS, JSON.stringify(ids));
  } catch (e) {
    // the set is only a convenience
  }
};

const FormatChip: FC<{ id: string; brief: ChannelBrief }> = ({ id, brief }) => {
  const integrationRef = useLaunchStore(
    (s) => s.selectedIntegrations.find((p) => p.integration.id === id)?.ref
  );
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));

  if (!brief.formats?.length) {
    return (
      <span className="text-[11px] font-[500] text-post0-muted bg-post0-fill rounded-full px-[7px]">
        {brief.format}
      </span>
    );
  }

  return (
    <span ref={ref} className="relative">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        className="text-[11px] font-[500] text-post0-muted bg-post0-fill hover:bg-post0-fill-strong rounded-full px-[7px]"
      >
        {brief.format} ▾
      </button>
      {open && (
        <span className="absolute z-[20] top-[calc(100%+4px)] start-1/2 -translate-x-1/2 bg-white border border-post0-line rounded-[12px] p-[4px] flex flex-col min-w-[96px] shadow-[0_8px_24px_rgba(36,43,46,0.12)]">
          {brief.formats.map((f) => (
            <button
              type="button"
              key={f.label}
              onClick={(e) => {
                e.stopPropagation();
                integrationRef?.current?.setSettings?.(f.settings);
                setOpen(false);
              }}
              className={clsx(
                'h-[30px] px-[10px] rounded-[8px] text-start text-[12.5px] hover:bg-post0-hover',
                f.active ? 'font-[600] text-post0-ink' : 'text-post0-muted'
              )}
            >
              {f.label}
            </button>
          ))}
        </span>
      )}
    </span>
  );
};

const SelectedAvatarFormat: FC<{ id: string }> = ({ id }) => {
  const channel = useComposerChannel(id);
  return channel ? <FormatChip id={id} brief={channel.brief} /> : null;
};

const Avatar: FC<{
  integration: Integrations;
  on: boolean;
  disabled: boolean;
  onClick: () => void;
}> = ({ integration, on, disabled, onClick }) => (
  <div
    onClick={disabled ? undefined : onClick}
    className={clsx(
      'flex flex-col items-center gap-[6px] w-[76px] mobile:w-[68px] shrink-0 text-[11.5px] text-center leading-[1.2]',
      on ? 'text-post0-ink font-[600]' : 'text-post0-muted',
      !disabled && 'cursor-pointer'
    )}
  >
    <ChannelAvatar integration={integration} on={on} />
    <span className="line-clamp-2 break-words max-w-full">
      {integration.name}
    </span>
    {on && <SelectedAvatarFormat id={integration.id} />}
  </div>
);

export const PostToStep: FC<{ n: number; customer?: ReactNode }> = ({
  n,
  customer,
}) => {
  const t = useT();
  const existing = useExistingData();
  const available = useAvailableIntegrations();
  const { selectedIntegrations, addOrRemoveSelectedIntegration, locked } =
    useLaunchStore(
      useShallow((s) => ({
        selectedIntegrations: s.selectedIntegrations,
        addOrRemoveSelectedIntegration: s.addOrRemoveSelectedIntegration,
        locked: s.locked,
      }))
    );
  const selected = selectedIntegrations.map((p) => p.integration.id);
  const usual = readLastChannels();
  const isUsual =
    !!selected.length &&
    usual.length === selected.length &&
    usual.every((id) => selected.includes(id));

  return (
    <Section
      n={n}
      title={t('post_to', 'Post to')}
      note={`${selected.length} ${t('of', 'of')} ${available.length}${
        isUsual ? ` · ${t('your_usual_set', 'your usual set')}` : ''
      }`}
      aside={customer}
    >
      {!existing.integration && (
        <GroupPicks available={available} selected={selected} locked={!!locked}
          toggle={item => addOrRemoveSelectedIntegration(item, {})} />
      )}
      <div
        className={clsx(
          'flex flex-wrap gap-y-[14px] p-[2px]',
          locked && 'opacity-50 pointer-events-none'
        )}
      >
        {available.map((integration) => (
          <Avatar
            key={integration.id}
            integration={integration}
            on={selected.includes(integration.id)}
            disabled={!!existing.integration}
            onClick={() => addOrRemoveSelectedIntegration(integration, {})}
          />
        ))}
      </div>
      {!!selected.length && !existing.integration && (
        <div className="mt-[14px] text-[12.5px] text-post0-muted bg-post0-canvas rounded-[8px] px-[12px] py-[9px]">
          {t(
            'format_is_picked_from_your_media',
            'Each channel picks its format from your media and settings. A format with ▾ can be switched.'
          )}
        </div>
      )}
    </Section>
  );
};

export const CaptionStep: FC<{
  n: number;
  globalFollowUpPolicy: FollowUpPolicy;
}> = ({ n, globalFollowUpPolicy }) => {
  const t = useT();
  const { channel } = useMainValues();
  // "Each channel" is step 4 once a channel is picked
  const picked = useLaunchStore((s) => s.selectedIntegrations.length > 0);
  return (
    <Section
      n={n}
      title={t('caption', 'Caption')}
      note={
        channel
          ? t('the_caption_of_this_post', 'The caption of this post.')
          : picked
          ? t(
              'shared_by_every_channel',
              'Shared by every channel. Tweak one in step 4.'
            )
          : t(
              'shared_by_every_channel_you_pick',
              'Shared by every channel you pick.'
            )
      }
    >
      <div className="post0-caption flex">
        <EditorWrapper
          totalPosts={1}
          value=""
          globalFollowUpPolicy={globalFollowUpPolicy}
        />
      </div>
    </Section>
  );
};

const ChannelRow: FC<{ id: string; globalFollowUpPolicy: FollowUpPolicy }> = ({
  id,
  globalFollowUpPolicy,
}) => {
  const t = useT();
  const existing = useExistingData();
  const channel = useComposerChannel(id);
  const {
    open,
    setOpenChannel,
    addRemoveInternal,
    hasOwnCaption,
    main,
    ownDate,
    setChannelDate,
  } = useLaunchStore(
    useShallow((s) => ({
      // the other channels of an existing post keep their own date
      ownDate: s.current !== id ? s.channelDates[id] : undefined,
      setChannelDate: s.setChannelDate,
      main: s.current === id,
      open: s.openChannel === id,
      setOpenChannel: s.setOpenChannel,
      addRemoveInternal: s.addRemoveInternal,
      hasOwnCaption: s.internal.some((p) => p.integration.id === id),
    }))
  );

  if (!channel) {
    return null;
  }
  const { integration, brief, missing, edited, caption } = channel;

  return (
    <div
      id={`channel-row-${id}`}
      className="group/row border-t border-post0-hair first:border-t-0"
    >
      <div
        onClick={() => setOpenChannel(open ? null : id)}
        className={clsx(
          'grid grid-cols-[minmax(22px,auto)_minmax(0,1fr)_auto_14px] items-center gap-[12px] px-[14px] py-[12px] cursor-pointer group-first/row:rounded-t-[19px]',
          open
            ? 'bg-post0-canvas'
            : 'hover:bg-post0-hover group-last/row:rounded-b-[19px]'
        )}
      >
        <PlatformIcon
          identifier={integration.identifier}
          size={20}
        />
        <div className="min-w-0">
          <b className="block font-[600] text-[13.5px] truncate">
            {integration.name}
            <span className="font-[400] text-post0-muted">
              {' '}
              · {brief.format}
            </span>
            {edited && (
              <i className="not-italic text-[11px] font-[600] text-post0-accent bg-[rgba(209,51,61,0.08)] rounded-full px-[7px] ms-[6px]">
                {t('edited', 'Edited')}
              </i>
            )}
          </b>
          <span className="block text-post0-muted text-[12.5px] truncate">
            {hasOwnCaption && !main
              ? `${t('own_caption', 'Own caption')}: “${caption}”`
              : brief.caption}
          </span>
        </div>
        <span
          className={clsx(
            'text-[12px] font-[600] whitespace-nowrap truncate mobile:max-w-[140px]',
            missing.length ? 'text-post0-accent' : 'text-post0-green-ink'
          )}
        >
          {missing.length
            ? capitalize(
                rowStatusText(missing, channel.settings, channel.fieldLabels)
              )
            : t('ready', 'Ready')}
        </span>
        <span className="text-post0-chevron text-[16px] text-center">
          {open ? '⌄' : '›'}
        </span>
      </div>
      <div
        className={clsx(
          'bg-post0-canvas ps-[48px] pe-[14px] pb-[14px] pt-[4px] flex-col gap-[10px] group-last/row:rounded-b-[19px] mobile:ps-[12px] mobile:pe-[12px]',
          open ? 'flex' : 'hidden'
        )}
      >
        {main ? null : !hasOwnCaption ? (
          <div className="flex items-center gap-[8px] h-[36px] border border-post0-line rounded-[8px] bg-white px-[10px] text-[13px] min-w-0">
            <span className="truncate min-w-0 text-post0-muted">
              {caption || t('no_caption_yet', 'No caption yet')}
            </span>
            <button
              type="button"
              onClick={() => addRemoveInternal(id)}
              className="ms-auto shrink-0 text-[12px] font-[600] underline underline-offset-2"
            >
              {t('customize', 'Customize')}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-[6px]">
            <div className="post0-caption flex bg-white rounded-[12px]">
              <EditingChannelContext.Provider value={id}>
                <EditorWrapper
                  totalPosts={1}
                  value=""
                  globalFollowUpPolicy={globalFollowUpPolicy}
                />
              </EditingChannelContext.Provider>
            </div>
            {!existing.integration && (
              <button
                type="button"
                onClick={() => addRemoveInternal(id)}
                className="self-start text-[12px] font-[600] text-post0-muted hover:text-post0-ink"
              >
                ↺ {t('use_the_shared_caption', 'Use the shared caption')}
              </button>
            )}
          </div>
        )}
        {ownDate && (
          <div className="flex max-w-[320px]">
            <Popover
              label={t('this_channel_posts_at', 'This channel posts at')}
              value={ownDate.format('ddd, MMM D, YYYY h:mm A')}
            >
              {() => (
                <DatePickerPanel
                  date={ownDate}
                  onChange={(d) => setChannelDate(id, d)}
                />
              )}
            </Popover>
          </div>
        )}
        <div id={`channel-settings-${id}`} className="post0-compact" />
      </div>
    </div>
  );
};

export const ChannelsStep: FC<{
  n: number;
  globalFollowUpPolicy: FollowUpPolicy;
}> = ({ n, globalFollowUpPolicy }) => {
  const t = useT();
  const { selected, channelState, openChannel, setOpenChannel } =
    useLaunchStore(
      useShallow((s) => ({
        selected: s.selectedIntegrations,
        channelState: s.channelState,
        openChannel: s.openChannel,
        setOpenChannel: s.setOpenChannel,
      }))
    );
  const ids = selected.map((p) => p.integration.id);
  const needs = ids.filter((id) => channelState[id]?.missing?.length);

  // the first row that needs input opens on its own, and the next one once
  // it is done, until the person opens or closes a row themselves
  const auto = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (auto.current !== undefined && openChannel !== auto.current) {
      return;
    }
    if (needs[0] && needs[0] !== openChannel) {
      auto.current = needs[0];
      setOpenChannel(needs[0]);
    }
  }, [needs.join(), openChannel]);

  if (!ids.length) {
    return null;
  }

  return (
    <Section
      n={n}
      title={t('each_channel', 'Each channel')}
      note={`${ids.length - needs.length} ${t('ready', 'ready')}${
        needs.length ? ` · ${needs.length} ${t('needs_you', 'needs you')}` : ''
      }`}
    >
      <div className="flex flex-col border border-post0-hair rounded-[20px]">
        {ids.map((id) => (
          <ChannelRow
            key={id}
            id={id}
            globalFollowUpPolicy={globalFollowUpPolicy}
          />
        ))}
      </div>
    </Section>
  );
};

const Popover: FC<{
  label: string;
  value: ReactNode;
  children: (close: () => void) => ReactNode;
}> = ({ label, value, children }) => {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  return (
    <div ref={ref} className="relative flex-1 min-w-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={clsx(
          'w-full text-start border rounded-[12px] px-[12px] py-[8px]',
          open ? 'border-post0-ink' : 'border-post0-line'
        )}
      >
        <small className="block text-[11px] text-post0-muted">{label}</small>
        <b className="block text-[14px] font-[500] truncate tabular-nums">
          {value}
        </b>
      </button>
      {open && (
        <div className="absolute z-[300] bottom-[calc(100%+8px)] start-0 bg-white border border-post0-line rounded-[16px] p-[12px] shadow-[0_18px_40px_rgba(36,43,46,0.14)] min-w-[280px]">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
};

const at = (day: dayjs.Dayjs, hour: number) =>
  day.hour(hour).minute(0).second(0).millisecond(0);

export const WhenStep: FC<{
  n: number;
  date: dayjs.Dayjs;
  setDate: (date: dayjs.Dayjs) => void;
  now: boolean;
  setNow: (now: boolean) => void;
  showRepeat: boolean;
  showNow: boolean;
}> = ({ n, date, setDate, now, setNow, showRepeat, showNow }) => {
  const t = useT();
  const { repeater, setRepeater, tags, setTags } = useLaunchStore(
    useShallow((s) => ({
      repeater: s.repeater,
      setRepeater: s.setRepeater,
      tags: s.tags,
      setTags: s.setTags,
    }))
  );
  const today = newDayjs();
  const tonight = at(today.hour() < 19 ? today : today.add(1, 'day'), 19);
  const morning = at(today.add(1, 'day'), 9);
  const quick = [
    { label: t('tonight', 'Tonight'), date: tonight },
    { label: t('tomorrow_morning', 'Tomorrow morning'), date: morning },
  ];
  const pick = (d: dayjs.Dayjs) => {
    setNow(false);
    setDate(d);
  };
  const repeatLabel =
    getRepeatList(t).find((p) => p.value === repeater)?.label ||
    t('never', 'Never');

  return (
    <Section
      n={n}
      title={t('when', 'When')}
      note={`${t('times_in', 'Times in')} ${getTimezone()}`}
    >
      <div className="flex flex-wrap gap-[8px] mb-[12px]">
        {showNow && (
          <Chip on={now} onClick={() => setNow(true)}>
            {t('now', 'Now')}
          </Chip>
        )}
        {quick.map((q) => (
          <Chip
            key={q.label}
            on={!now && date.isSame(q.date, 'minute')}
            onClick={() => pick(q.date)}
          >
            {q.label}
            <small className="opacity-[0.65] font-[400]">
              {q.date.format('h:mm A')}
            </small>
          </Chip>
        ))}
      </div>
      <div className="flex gap-[10px] mobile:flex-col">
        <Popover
          label={t('date', 'Date')}
          value={
            now
              ? t('right_away', 'Right away')
              : date.format('ddd, MMM D, YYYY')
          }
        >
          {() => <DatePickerPanel date={date} onChange={pick} />}
        </Popover>
        <Popover
          label={t('time', 'Time')}
          value={now ? '—' : date.format('h:mm A')}
        >
          {() => <DatePickerPanel date={date} onChange={pick} />}
        </Popover>
        {showRepeat && (
          <Popover label={t('repeat', 'Repeat')} value={repeatLabel}>
            {(close) => (
              <RepeatComponent
                list
                repeat={repeater}
                onChange={(value) => {
                  setRepeater(value);
                  close();
                }}
              />
            )}
          </Popover>
        )}
      </div>
      {showRepeat && (
        <div className="post0-compact mt-[12px] flex">
          <TagsComponent
            name="tags"
            label={t('tags', 'Tags')}
            initial={tags}
            onChange={(e) => setTags(e.target.value)}
          />
        </div>
      )}
    </Section>
  );
};
