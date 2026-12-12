'use client';

import React, {
  ChangeEvent,
  ClipboardEvent,
  FC,
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Button } from '@post0/react/form/button';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { hasExtension } from '@post0/helpers/utils/has.extension';
import { Media } from '@prisma/client';
import { useMediaDirectory } from '@post0/react/helpers/use.media.directory';
import { useSettings } from '@post0/frontend/components/launches/helpers/use.values';
import EventEmitter from 'events';
import { useToaster } from '@post0/react/toaster/toaster';
import clsx from 'clsx';
import { VideoFrame } from '@post0/react/helpers/video.frame';
import { useUppyUploader } from '@post0/frontend/components/media/new.uploader';
import dynamic from 'next/dynamic';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { AiImage } from '@post0/frontend/components/launches/ai.image';
import { DropFiles } from '@post0/frontend/components/layout/drop.files';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { ThirdPartyMedia } from '@post0/frontend/components/third-parties/third-party.media';
import { ReactSortable } from 'react-sortablejs';
import { AiVideo } from '@post0/frontend/components/launches/ai.video';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { Skeleton } from '@post0/frontend/components/design/primitives';
import { ThirdPartyMediaLibrary } from '@post0/frontend/components/third-parties/third-party.media-library';
import { Dashboard } from '@uppy/react';
import { useClickOutside } from '@mantine/hooks';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
  DeleteCircleIcon,
  CloseCircleIcon,
  DragHandleIcon,
  InsertMediaIcon,
  DesignMediaIcon,
  VerticalDividerIcon,
  TrashIcon,
} from '@post0/frontend/components/ui/icons';
import { useLaunchStore } from '@post0/frontend/components/new-launch/store';
import { useShallow } from 'zustand/react/shallow';
import { LoadingComponent } from '@post0/frontend/components/layout/loading';
import { useDebounce } from 'use-debounce';
import { useOpenMediaViewer } from '@post0/frontend/components/media/media.viewer';
const Polonto = dynamic(
  () => import('@post0/frontend/components/launches/polonto')
);
const showModalEmitter = new EventEmitter();
// on phones the media library takes the whole screen
export const mediaLibrarySize = () =>
  window.matchMedia('(max-width: 1025px)').matches
    ? '100%'
    : 'calc(100% - 80px)';
export const Pagination: FC<{
  current: number;
  totalPages: number;
  setPage: (num: number) => void;
}> = (props) => {
  const t = useT();

  const { current, totalPages, setPage } = props;

  const paginationItems = useMemo(() => {
    // Convert to 1-based for algorithm (current is 0-based)
    const c = current + 1;
    const m = totalPages;

    // If total pages <= 10, show all pages
    if (m <= 10) {
      return Array.from({ length: m }, (_, i) => i + 1);
    }

    const delta = 3;
    const left = c - delta;
    const right = c + delta + 1;
    const range: number[] = [];
    const rangeWithDots: (number | '...')[] = [];
    let l: number | undefined;

    // Build the range of pages to show
    for (let i = 1; i <= m; i++) {
      if (i === 1 || i === m || (i >= left && i < right)) {
        range.push(i);
      }
    }

    // Add dots where there are gaps
    for (const i of range) {
      if (l !== undefined) {
        if (i - l === 2) {
          rangeWithDots.push(l + 1);
        } else if (i - l !== 1) {
          rangeWithDots.push('...');
        }
      }
      rangeWithDots.push(i);
      l = i;
    }

    // Limit to maximum 10 items by trimming pages near edges if needed
    while (rangeWithDots.length > 10) {
      const currentIndex = rangeWithDots.findIndex((item) => item === c);
      if (currentIndex !== -1 && currentIndex > rangeWithDots.length / 2) {
        // Current is in second half, remove one item from start side
        rangeWithDots.splice(2, 1);
      } else {
        // Current is in first half, remove one item from end side
        rangeWithDots.splice(-3, 1);
      }
    }

    return rangeWithDots;
  }, [current, totalPages]);

  return (
    <ul className="flex flex-row flex-wrap items-center gap-1 justify-center mt-[15px]">
      <li className={clsx(current === 0 && 'opacity-20 pointer-events-none')}>
        <div
          className="cursor-pointer inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 h-10 px-4 py-2 gap-1 ps-2.5 text-gray-400 hover:text-white border-[#1F1F1F] hover:bg-forth"
          aria-label="Go to previous page"
          onClick={() => setPage(current - 1)}
        >
          <ChevronLeftIcon className="lucide lucide-chevron-left h-4 w-4" />
          <span className="mobile:hidden">{t('previous', 'Previous')}</span>
        </div>
      </li>
      {paginationItems.map((item, index) => (
        // phones show "2 / 6" instead of the page numbers
        <li key={index} className="mobile:hidden">
          {item === '...' ? (
            <span className="inline-flex items-center justify-center h-10 w-10 text-textColor select-none">
              ...
            </span>
          ) : (
            <div
              aria-current="page"
              onClick={() => setPage(item - 1)}
              className={clsx(
                'cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 border hover:bg-forth h-10 w-10 hover:text-white border-newBorder',
                current === item - 1
                  ? 'bg-forth !text-white'
                  : 'text-textColor hover:text-white'
              )}
            >
              {item}
            </div>
          )}
        </li>
      ))}
      <li className="hidden mobile:flex h-10 items-center px-[8px] text-[14px] text-textColor">
        {current + 1} / {totalPages}
      </li>
      <li
        className={clsx(
          current + 1 === totalPages && 'opacity-20 pointer-events-none'
        )}
      >
        <a
          className="text-textColor hover:text-white group cursor-pointer inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 h-10 px-4 py-2 gap-1 pe-2.5 text-gray-400 border-[#1F1F1F] hover:bg-forth"
          aria-label="Go to next page"
          onClick={() => setPage(current + 1)}
        >
          <span className="mobile:hidden">{t('next', 'Next')}</span>
          <ChevronRightIcon className="lucide lucide-chevron-right h-4 w-4" />
        </a>
      </li>
    </ul>
  );
};
export const ShowMediaBoxModal: FC = () => {
  const modals = useModals();
  const t = useT();
  useEffect(() => {
    showModalEmitter.on('show-modal', (cCallback) => {
      modals.openModal({
        title: t('media_library', 'Media Library'),
        askClose: false,
        closeOnEscape: true,
        fullScreen: true,
        size: mediaLibrarySize(),
        height: mediaLibrarySize(),
        children: (close) => (
          <MediaBox
            setMedia={(media) => cCallback(media[0])}
            closeModal={close}
          />
        ),
      });
    });
    return () => {
      showModalEmitter.removeAllListeners('show-modal');
    };
  }, []);
  return null;
};
export const showMediaBox = (
  callback: (params: { id: string; path: string }) => void
) => {
  showModalEmitter.emit('show-modal', callback);
};
// One file on the Media page: the preview, its name and date underneath, and
// an overflow menu with the actions (there is no hover on phones).
const MediaLibraryTile: FC<{
  media: any;
  onPreview: () => void;
  onDelete: () => void;
}> = ({ media, onPreview, onDelete }) => {
  const t = useT();
  const mediaDirectory = useMediaDirectory();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false));
  const isVideo = hasExtension(media.path, 'mp4');
  const name = media.originalName || media.name;
  const menuItem =
    'h-[40px] px-[10px] rounded-[8px] flex items-center gap-[10px] text-[14px] text-start outline-none hover:bg-post0-hover focus-visible:bg-post0-hover';
  return (
    <div
      ref={ref}
      className={clsx('flex flex-col gap-[8px] min-w-0', open && 'relative z-[30]')}
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
    >
      <div className="relative">
        <button
          type="button"
          onClick={onPreview}
          aria-label={`${t('preview', 'Preview')} ${name}`}
          className="block w-full aspect-square rounded-[12px] overflow-hidden bg-post0-fill cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
        >
          {isVideo ? (
            <VideoFrame url={mediaDirectory.set(media.path)} />
          ) : (
            <img
              width="100%"
              height="100%"
              className="w-full h-full object-cover"
              src={mediaDirectory.set(media.path)}
              alt={name}
            />
          )}
        </button>
        <button
          type="button"
          aria-label={t('media_options', 'Media options')}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="absolute top-[8px] end-[8px] w-[32px] h-[32px] rounded-full bg-white shadow-[0_1px_3px_rgba(36,43,46,0.25)] flex items-center justify-center text-post0-ink outline-none transition-colors hover:bg-post0-hover focus-visible:ring-2 focus-visible:ring-post0-ink mobile:after:content-[''] mobile:after:absolute mobile:after:-inset-[4px]"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
          >
            <circle cx="3" cy="8" r="1.4" />
            <circle cx="8" cy="8" r="1.4" />
            <circle cx="13" cy="8" r="1.4" />
          </svg>
        </button>
        {open && (
          <div
            role="menu"
            className="absolute end-[8px] top-[44px] z-[10] min-w-[150px] p-[6px] rounded-[12px] bg-white border border-post0-line shadow-menu flex flex-col text-post0-ink"
          >
            <button
              type="button"
              role="menuitem"
              className={menuItem}
              onClick={() => {
                setOpen(false);
                onPreview();
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="text-post0-muted"
              >
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              {t('preview', 'Preview')}
            </button>
            <button
              type="button"
              role="menuitem"
              className={clsx(menuItem, 'text-post0-accent')}
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
            >
              <TrashIcon size={16} />
              {t('delete', 'Delete')}
            </button>
          </div>
        )}
      </div>
      <div className="px-[2px] min-w-0">
        <div className="text-[13px] font-[500] text-post0-ink truncate">
          {name}
        </div>
        <div className="text-[12px] text-post0-muted truncate">
          {isVideo
            ? t('media_type_video', 'Video')
            : t('media_type_image', 'Image')}
          {!!media.createdAt &&
            ` · ${new Date(media.createdAt).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}`}
        </div>
      </div>
    </div>
  );
};

const CHUNK_SIZE = 1024 * 1024;
const MAX_UPLOAD_SIZE = 1024 * 1024 * 1024; // 1 GB
export const MediaBox: FC<{
  setMedia: (params: { id: string; path: string }[]) => void;
  standalone?: boolean;
  type?: 'image' | 'image-static' | 'video';
  closeModal: () => void;
}> = ({ type, standalone, setMedia }) => {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [debouncedSearch] = useDebounce(search, 300);
  const fetch = useFetch();
  const modals = useModals();
  const toaster = useToaster();
  useEffect(() => {
    setPage(0);
  }, [debouncedSearch]);
  const loadMedia = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page + 1) });
    if (debouncedSearch.trim()) {
      params.set('search', debouncedSearch.trim());
    }
    return (await fetch(`/media?${params.toString()}`)).json();
  }, [page, debouncedSearch]);
  const { data, mutate, isLoading } = useSWR(
    `get-media-${page}-${debouncedSearch}`,
    loadMedia
  );
  const [selected, setSelected] = useState([]);
  const t = useT();
  const uploaderRef = useRef<any>(null);
  const mediaDirectory = useMediaDirectory();
  const [loading, setLoading] = useState(false);

  const uppy = useUppyUploader({
    allowedFileTypes:
      type == 'image'
        ? 'image/*'
        : type == 'image-static'
        ? 'image/jpeg,image/png'
        : type == 'video'
        ? 'video/mp4'
        : 'image/*,video/mp4',
    onUploadSuccess: async (arr) => {
      await mutate();
      if (standalone) {
        return;
      }
      setSelected((prevSelected) => {
        return [...prevSelected, ...arr];
      });
    },
    onStart: () => setLoading(true),
    onEnd: () => setLoading(false),
  });

  // uploader messages (errors, processing warnings) stay after the upload ends
  const [uploadInfo, setUploadInfo] = useState(false);
  useEffect(() => {
    const show = () => setUploadInfo(true);
    const hide = () => setUploadInfo(false);
    uppy.on('info-visible', show);
    uppy.on('info-hidden', hide);
    return () => {
      uppy.off('info-visible', show);
      uppy.off('info-hidden', hide);
    };
  }, [uppy]);

  const addRemoveSelected = useCallback(
    (media: any) => () => {
      if (standalone) {
        return;
      }
      const exists = selected.find((p: any) => p.id === media.id);
      if (exists) {
        setSelected(selected.filter((f: any) => f.id !== media.id));
        return;
      }
      setSelected([...selected, media]);
    },
    [selected]
  );

  const addMedia = useCallback(async () => {
    if (standalone) {
      return;
    }
    // @ts-ignore
    setMedia(selected);
    modals.closeCurrent();
  }, [selected]);

  const addToUpload = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      const totalSize = files.reduce((acc, file) => acc + file.size, 0);

      if (totalSize > MAX_UPLOAD_SIZE) {
        toaster.show(
          t(
            'upload_size_limit_exceeded',
            'Upload size limit exceeded. Maximum 1 GB per upload session.'
          ),
          'warning'
        );
        return;
      }

      setLoading(true);

      // @ts-ignore
      uppy.addFiles(files);
    },
    [toaster, t]
  );

  const dragAndDrop = useCallback(
    async (event: ClipboardEvent<HTMLDivElement> | File[]) => {
      // @ts-ignore
      const clipboardItems = event.map((p) => ({
        kind: 'file',
        getAsFile: () => p,
      }));
      if (!clipboardItems) {
        return;
      }

      const files: File[] = [];
      // @ts-ignore
      for (const item of clipboardItems) {
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) {
            files.push(file);
          }
        }
      }

      const totalSize = files.reduce((acc, file) => acc + file.size, 0);

      if (totalSize > MAX_UPLOAD_SIZE) {
        toaster.show(
          t(
            'upload_size_limit_exceeded',
            'Upload size limit exceeded. Maximum 1 GB per upload session.'
          ),
          'warning'
        );
        return;
      }

      setLoading(true);

      for (const file of files) {
        uppy.addFile(file);
      }
    },
    [toaster, t]
  );

  const maximize = useCallback(
    (media: Media) => async (e?: any) => {
      e?.stopPropagation();
      modals.openModal({
        title: '',
        top: 10,
        children: (
          <div className="w-full flex items-center justify-center p-[24px] mobile:p-[12px]">
            {hasExtension(media.path, 'mp4') ? (
              <VideoFrame
                autoplay={true}
                url={mediaDirectory.set(media.path)}
              />
            ) : (
              <img
                className="max-w-full max-h-[70vh] object-contain rounded-[8px]"
                src={mediaDirectory.set(media.path)}
                alt="media"
              />
            )}
          </div>
        ),
      });
    },
    []
  );

  const deleteImage = useCallback(
    (media: Media) => async (e?: any) => {
      e?.stopPropagation();
      if (
        !(await deleteDialog(
          t(
            'delete_media_text',
            'This removes the file from your media library.'
          ),
          undefined,
          t('delete_media_title', 'Delete this file?'),
          undefined,
          true
        ))
      ) {
        return;
      }
      const response = await fetch(`/media/${media.id}`, {
        method: 'DELETE',
      });
      if (response.status === 409) {
        toaster.show(
          t(
            'media_used_by_upcoming_post',
            'This file is used by a scheduled or draft post. Remove it from that post first.'
          ),
          'warning'
        );
        return;
      }
      mutate();
    },
    [mutate, toaster, t]
  );

  // phones have no hover, so the selected media are deleted together
  const deleteSelected = useCallback(async () => {
    if (
      !(await deleteDialog(
        t(
          'delete_media_text_selected',
          'This removes the selected files from your media library.'
        ),
        undefined,
        t('delete_selected_media_title', 'Delete the selected files?'),
        undefined,
        true
      ))
    ) {
      return;
    }
    const toDelete = selected;
    setSelected([]);
    try {
      await Promise.all(
        toDelete.map((media: any) =>
          fetch(`/media/${media.id}`, {
            method: 'DELETE',
          })
        )
      );
    } finally {
      const result = await mutate();
      // deleting a whole last page leaves nothing to show there
      if (page >= (result?.pages || 1)) {
        setPage(Math.max(0, (result?.pages || 1) - 1));
      }
    }
  }, [selected, mutate, page, t]);

  // The Media page's one primary action is an ink pill (just the plus on
  // phones, next to the search). Beside the picker's own primary, "Add selected
  // media", it is an outline pill.
  const uploadButton = (compactOnPhone: boolean) => {
    return (
      <button
        disabled={loading}
        onClick={() => uploaderRef?.current?.click()}
        aria-label={t('upload', 'Upload')}
        className={clsx(
          'relative shrink-0 cursor-pointer flex gap-[8px] h-[40px] px-[18px] justify-center items-center rounded-full text-[14px] font-[600] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink disabled:cursor-default',
          standalone
            ? clsx(
                'bg-post0-ink text-white hover:opacity-90',
                compactOnPhone && 'mobile:w-[40px] mobile:px-0'
              )
            : 'bg-white border border-post0-line text-post0-ink hover:bg-post0-hover'
        )}
      >
        {loading ? (
          <div className="absolute left-[50%] top-[50%] -translate-y-[50%] -translate-x-[50%]">
            <div
              className={clsx(
                'animate-spin h-[20px] w-[20px] border-[3px] border-t-transparent rounded-full',
                standalone ? 'border-white' : 'border-post0-ink'
              )}
            />
          </div>
        ) : (
          <PlusIcon size={14} />
        )}
        <div
          className={clsx(
            loading && 'invisible',
            standalone && compactOnPhone && 'mobile:sr-only'
          )}
        >
          {t('upload', 'Upload')}
        </div>
      </button>
    );
  };
  const btn = uploadButton(false);

  const noMedia = !isLoading && !data?.results?.length;
  const uploadCopy =
    type === 'video'
      ? t(
          'upload_videos_max_1gb',
          'Upload videos (up to 1 GB each), or drag them here.'
        )
      : type === 'image' || type === 'image-static'
      ? t(
          'upload_photos_max_1gb',
          'Upload photos (up to 1 GB each), or drag them here.'
        )
      : t(
          'upload_videos_or_photos_max_1gb',
          'Upload videos or photos (up to 1 GB each), or drag them here.'
        );

  return (
    <DropFiles disabled={loading} className="flex flex-col flex-1" onDrop={dragAndDrop}>
      <div className="flex flex-col flex-1">
        <div
          className={clsx(
            'flex items-center gap-[12px]',
            !standalone && 'mobile:flex-wrap',
            noMedia && !debouncedSearch && 'hidden'
          )}
        >
          <div className={clsx('flex-1', !standalone && 'mobile:basis-full')}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('search_media_by_name', 'Search by file name')}
              aria-label={t('search_media_by_name', 'Search by file name')}
              className="w-full h-[40px] px-[14px] rounded-[10px] bg-post0-canvas border border-post0-line text-[14px] text-post0-ink placeholder:text-post0-placeholder outline-none focus:border-post0-ink"
            />
          </div>
          <input
            type="file"
            ref={uploaderRef}
            onChange={addToUpload}
            className="hidden"
            multiple={true}
          />
          <div className={clsx('flex gap-[8px]', !standalone && 'mobile:hidden')}>
            {uploadButton(true)}
            <ThirdPartyMediaLibrary onImported={() => mutate()} />
          </div>
          {!standalone && !!data?.results?.length && (
            <div className="hidden mobile:block basis-full text-[14px] font-[600]">
              {t(
                'select_or_upload_pictures_max_1gb',
                'Select or upload pictures (maximum 1 GB per upload).'
              )}
            </div>
          )}
          {!!selected.length && (
            <div
              onClick={deleteSelected}
              className="hidden mobile:flex basis-full justify-center items-center gap-[8px] h-[24px] text-[15px] font-[600] text-[#FF3F3F] cursor-pointer select-none"
            >
              <TrashIcon size={18} />
              {t('delete_selected', 'Delete Selected')} ({selected.length})
            </div>
          )}
        </div>
        <div
          className={clsx(
            'w-full pointer-events-none relative mt-[5px] mb-[5px]',
            // the upload progress only takes room while there is something to show
            !loading && !uploadInfo && 'hidden'
          )}
        >
          <div className="w-full h-[46px] overflow-hidden absolute left-0 bg-newBgColorInner uppyChange">
            <Dashboard
              height={46}
              uppy={uppy}
              id={`uploader`}
              showProgressDetails={true}
              hideUploadButton={true}
              hideRetryButton={true}
              hidePauseResumeButton={true}
              hideCancelButton={true}
              hideProgressAfterFinish={true}
            />
          </div>
          <div className="w-full h-[46px] uppyChange" />
        </div>
        <div className={clsx('flex-1 relative', standalone && 'mt-[16px]')}>
          <div
            className={clsx(
              standalone
                ? 'grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-[16px] gap-y-[20px] content-start'
                : 'absolute -left-[3px] -top-[3px] withp3 h-full overflow-x-hidden overflow-y-auto scrollbar scrollbar-thumb-newColColor scrollbar-track-newBgColorInner mobile:-left-[6px] mobile:-top-[6px] mobile:!w-[calc(100%+12px)] mobile:!h-[calc(100%+12px)]',
              noMedia &&
                (standalone
                  ? '!flex min-h-[420px] justify-center items-center flex-col'
                  : 'flex justify-center items-center gap-[20px] flex-col')
            )}
          >
            {noMedia && !!debouncedSearch && (
              <div className="flex flex-col items-center gap-[8px] text-center px-[16px]">
                <div className="text-[18px] font-[600] text-post0-ink">
                  {t('no_media_matches', 'No media matches "{{query}}"', {
                    query: debouncedSearch.trim(),
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-[14px] font-[600] text-post0-ink underline underline-offset-2 hover:opacity-70 py-[8px]"
                >
                  {t('clear_search', 'Clear search')}
                </button>
              </div>
            )}
            {noMedia && !debouncedSearch && (
              <div className="flex flex-col items-center gap-[12px] text-center px-[16px]">
                <div className="w-[56px] h-[56px] rounded-full bg-post0-fill flex items-center justify-center text-post0-muted">
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="4" width="18" height="16" rx="3" />
                    <circle cx="9" cy="10" r="1.75" />
                    <path d="m21 16-5-5-8 8" />
                  </svg>
                </div>
                <div className="text-[20px] font-[600] text-post0-ink">
                  {t(
                    'you_dont_have_any_media_yet',
                    "You don't have any media yet"
                  )}
                </div>
                <div className="max-w-[360px] text-[14px] text-post0-muted">
                  {uploadCopy}
                </div>
                <div className="mt-[8px] flex gap-[8px] mobile:w-auto">
                  {btn}
                  <ThirdPartyMediaLibrary onImported={() => mutate()} />
                </div>
              </div>
            )}
            {isLoading && (
              <>
                {[...new Array(16)].map((_, i) =>
                  standalone ? (
                    <Skeleton key={i} className="aspect-square rounded-[12px]" />
                  ) : (
                    <div
                      className={clsx(
                        'px-[3px] py-[3px] mobile:p-[6px] float-left rounded-[6px] cursor-pointer w8-max mobile:!w-1/2 mobile:!max-w-[50%] aspect-square'
                      )}
                      key={i}
                    >
                      <div className="w-full h-full bg-newSep rounded-[6px] animate-pulse" />
                    </div>
                  )
                )}
              </>
            )}
            {data?.results
              ?.filter((f: any) => {
                if (type === 'video') {
                  return hasExtension(f.path, 'mp4');
                } else if (type === 'image') {
                  return !hasExtension(f.path, 'mp4');
                } else if (type === 'image-static') {
                  return ['jpg', 'jpeg', 'png'].some((ext) =>
                    hasExtension(f.path, ext)
                  );
                }
                return true;
              })
              .map((media: any) =>
                standalone ? (
                  <MediaLibraryTile
                    key={media.id}
                    media={media}
                    onPreview={() => maximize(media)()}
                    onDelete={() => deleteImage(media)()}
                  />
                ) : (
                <div
                  className="group px-[3px] py-[3px] mobile:p-[6px] float-left rounded-[6px] w8-max mobile:!w-1/2 mobile:!max-w-[50%] aspect-square cursor-pointer"
                  key={media.id}
                >
                  <div
                    className={clsx(
                      'w-full h-full rounded-[6px] border-[4px] relative',
                      !!selected.find((p) => p.id === media.id)
                        ? 'border-btnPrimary'
                        : 'border-transparent'
                    )}
                    onClick={addRemoveSelected(media)}
                  >
                    {!!selected.find((p: any) => p.id === media.id) ? (
                      <div className="text-white flex z-[101] justify-center items-center text-[14px] font-[500] w-[24px] h-[24px] rounded-full bg-btnPrimary absolute -bottom-[10px] -end-[10px]">
                        {selected.findIndex((z: any) => z.id === media.id) + 1}
                      </div>
                    ) : (
                      <DeleteCircleIcon
                        className={clsx(
                          'cursor-pointer hidden z-[100] group-hover:block absolute -top-[5px] -end-[5px]',
                          // the picker deletes the selected media on phones
                          !standalone && 'mobile:!hidden'
                        )}
                        onClick={deleteImage(media)}
                      />
                    )}
                    <div
                      className={clsx(
                        'absolute bottom-[10px] start-[10px] end-[10px] z-[100] truncate text-end mobile:text-[12px] rounded-[4px] px-[6px] bg-black/60 text-white',
                        !standalone && 'mobile:hidden'
                      )}
                    >
                      {media.originalName}
                    </div>
                    <div className="w-full h-full rounded-[6px] overflow-hidden relative">
                      <div className="absolute z-[20] left-[50%] top-[50%] -translate-x-[50%] -translate-y-[50%]">
                        <div
                          onClick={maximize(media)}
                          className={clsx(
                            'cursor-pointer p-[4px] bg-black/40 hidden group-hover:block hover:scale-150 transition-all',
                            !standalone && 'mobile:!hidden'
                          )}
                        >
                          <svg
                            width="30"
                            height="30"
                            viewBox="0 0 14 14"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                          >
                            <path
                              d="M2 9H0V14H5V12H2V9ZM0 5H2V2H5V0H0V5ZM12 12H9V14H14V9H12V12ZM9 0V2H12V5H14V0H9Z"
                              fill="#F1F5F9"
                            />
                          </svg>
                        </div>
                      </div>
                      {hasExtension(media.path, 'mp4') ? (
                        <VideoFrame url={mediaDirectory.set(media.path)} />
                      ) : (
                        <img
                          width="100%"
                          height="100%"
                          className="w-full h-full object-cover"
                          src={mediaDirectory.set(media.path)}
                          alt="media"
                        />
                      )}
                    </div>
                  </div>
                </div>
                )
              )}
          </div>
        </div>
        {(data?.pages || 0) > 1 && (
          <Pagination
            current={page}
            totalPages={data?.pages}
            setPage={setPage}
          />
        )}
        {!standalone && (
          <div className="flex justify-end mt-[32px] gap-[8px] mobile:flex-col mobile:mt-[16px] mobile:gap-[12px]">
            {!isLoading && !!data?.results?.length && (
              <div className="hidden mobile:flex gap-[8px] mobile:child:flex-1">
                {btn}
                <ThirdPartyMediaLibrary onImported={() => mutate()} />
              </div>
            )}
            <button
              onClick={() => modals.closeCurrent()}
              className="cursor-pointer h-[52px] px-[20px] items-center justify-center border border-newTextColor/10 flex rounded-[10px] mobile:hidden"
            >
              {t('cancel', 'Cancel')}
            </button>
            {!isLoading && !!data?.results?.length && (
              <button
                onClick={standalone ? () => {} : addMedia}
                disabled={selected.length === 0}
                className="cursor-pointer text-white disabled:opacity-80 disabled:cursor-not-allowed h-[52px] px-[20px] items-center justify-center bg-btnPrimary flex rounded-full mobile:h-[44px] mobile:rounded-[8px] mobile:font-[600] mobile:disabled:opacity-100 mobile:disabled:bg-btnSimple mobile:disabled:text-textItemBlur"
              >
                {t('add_selected_media', 'Add selected media')}
              </button>
            )}
          </div>
        )}
      </div>
    </DropFiles>
  );
};
export const MultiMediaComponent: FC<{
  label: string;
  description: string;
  mediaNotAvailable?: boolean;
  dummy: boolean;
  allData: {
    content: string;
    id?: string;
    image?: Array<{
      id: string;
      path: string;
    }>;
  }[];
  value?: Array<{
    path: string;
    id: string;
  }>;
  // the media shows somewhere else, only the tools stay
  hideMedia?: boolean;
  text: string;
  name: string;
  error?: any;
  onOpen?: () => void;
  onClose?: () => void;
  // show how each channel of the post displays the media in the viewer
  channelCheck?: boolean;
  toolBar?: React.ReactNode;
  // after the tools, outside of their scroll
  toolBarEnd?: React.ReactNode;
  toolsClassName?: string;
  toolsStyle?: React.CSSProperties;
  information?: React.ReactNode;
  mediaSummary?: React.ReactNode;
  insertInContent?: (media: Array<{ id: string; path: string }>) => void;
  onChange: (event: {
    target: {
      name: string;
      value?: Array<{
        id: string;
        path: string;
        alt?: string;
        thumbnail?: string;
        thumbnailTimestamp?: number;
      }>;
    };
  }) => void;
}> = (props) => {
  const {
    name,
    error,
    text,
    onChange,
    value,
    allData,
    dummy,
    toolBar,
    toolBarEnd,
    toolsClassName,
    toolsStyle,
    information,
    mediaSummary,
    mediaNotAvailable,
    insertInContent,
    channelCheck,
    hideMedia,
  } = props;
  const user = useUser();
  const openMediaViewer = useOpenMediaViewer();
  const modals = useModals();
  const t = useT();
  useEffect(() => {
    if (value) {
      setCurrentMedia(value);
    }
  }, [value]);

  const [currentMedia, setCurrentMedia] = useState(value);
  const mediaDirectory = useMediaDirectory();
  const changeMedia = useCallback(
    (
      m:
        | {
            path: string;
            id: string;
          }
        | {
            path: string;
            id: string;
          }[]
    ) => {
      const mediaArray = Array.isArray(m) ? m : [m];
      if (insertInContent) {
        insertInContent(mediaArray);
        return;
      }

      const newMedia = [...(currentMedia || []), ...mediaArray];
      setCurrentMedia(newMedia);
      onChange({
        target: {
          name,
          value: newMedia,
        },
      });
    },
    [currentMedia, insertInContent]
  );
  const updateMedia = useCallback(
    (newMedia: any[]) => {
      setCurrentMedia(newMedia);
      onChange({ target: { name, value: newMedia } });
    },
    [name, onChange]
  );

  const viewMedia = useCallback(
    (list: any[], index: number, isNew?: boolean) => {
      openMediaViewer({
        media: list,
        index,
        isNew,
        channelCheck,
        onChange: updateMedia,
      });
    },
    [openMediaViewer, channelCheck, updateMedia]
  );

  // show a generated image right away instead of attaching it unseen
  const aiImageGenerated = useCallback(
    (image: { id: string; path: string }) => {
      changeMedia(image);
      if (!insertInContent) {
        const list = [...(currentMedia || []), image];
        viewMedia(list, list.length - 1, true);
      }
    },
    [changeMedia, insertInContent, currentMedia, viewMedia]
  );

  const showModal = useCallback(() => {
    modals.openModal({
      title: t('media_library', 'Media Library'),
      askClose: false,
      closeOnEscape: true,
      fullScreen: true,
      size: mediaLibrarySize(),
      height: mediaLibrarySize(),
      children: (close) => (
        <MediaBox
          setMedia={changeMedia}
          closeModal={close}
          type={insertInContent ? 'image' : undefined}
        />
      ),
    });
  }, [changeMedia, insertInContent, t]);

  const clearMedia = useCallback(
    (topIndex: number) => () => {
      const newMedia = currentMedia?.filter((f, index) => index !== topIndex);
      setCurrentMedia(newMedia);
      onChange({
        target: {
          name,
          value: newMedia,
        },
      });
    },
    [currentMedia]
  );

  const designMedia = useCallback(() => {
    if (!!user?.tier?.ai && !dummy) {
      modals.openModal({
        askClose: false,
        title: t('design_media', 'Design media'),
        size: '80%',
        children: (close) => (
          <Polonto setMedia={changeMedia} closeModal={close} />
        ),
      });
    }
  }, [changeMedia, t]);

  return (
    <>
      <div className="b1 flex flex-col gap-[8px] mobile:gap-[16px] rounded-bl-[8px] select-none w-full">
        <div className="flex flex-wrap items-center gap-[10px] px-[12px] mobile:px-0 mobile:empty:hidden">
          {!!currentMedia?.length && !hideMedia && (
            <ReactSortable
              list={currentMedia}
              setList={(value) =>
                onChange({ target: { name: 'upload', value } })
              }
              className="flex gap-[10px] sortable-container"
              animation={200}
              swap={true}
              handle=".dragging"
            >
              {currentMedia.map((media, index) => (
                  <div key={media.id} className="cursor-pointer rounded-[5px] w-[40px] h-[40px] mobile:w-[60px] mobile:h-[60px] mobile:rounded-[8px] border-2 mobile:border-0 border-tableBorder relative flex transition-all">
                    <DragHandleIcon className="z-[20] dragging absolute pe-[1px] pb-[3px] -start-[4px] -top-[4px] cursor-move" />

                    <div
                      className="w-full h-full relative group cursor-zoom-in"
                      onClick={() => viewMedia(currentMedia, index)}
                    >
                      {hasExtension(media?.path, 'mp4') ? (
                        <VideoFrame url={mediaDirectory.set(media?.path)} />
                      ) : (
                        <img
                          className="w-full h-full object-cover rounded-[4px] mobile:rounded-[8px]"
                          src={mediaDirectory.set(media?.path)}
                        />
                      )}
                    </div>

                    <CloseCircleIcon
                      onClick={clearMedia(index)}
                      className="absolute -end-[4px] -top-[4px] mobile:-end-[8px] mobile:-top-[8px] mobile:w-[24px] mobile:h-[24px] z-[20] rounded-full bg-white"
                    />
                  </div>
              ))}
            </ReactSortable>
          )}
          {!hideMedia && mediaSummary}
        </div>
        {/* on phones the info stays with the post, the tools can move to the bottom */}
        {information && (
          <div className="hidden mobile:flex justify-end">{information}</div>
        )}
        <div
          className={clsx(
            'flex gap-[8px] px-[12px] mobile:px-0 border-t border-newColColor mobile:border-t-0 w-full b1 text-textColor',
            toolsClassName
          )}
          style={toolsStyle}
        >
          <div className="flex gap-[8px] mobile:gap-[4px] mobile:flex-1 mobile:min-w-0 mobile:overflow-x-auto mobile:scrollbar-none b1">
            {!mediaNotAvailable && (
              <div className="flex py-[10px] mobile:py-0 mobile:shrink-0 b2 items-center gap-[4px]">
                <div
                  onClick={showModal}
                  className="cursor-pointer h-[32px] mobile:h-[40px] min-w-[32px] mobile:min-w-[40px] rounded-[8px] justify-center items-center flex text-post0-muted hover:text-post0-ink hover:bg-post0-hover transition-colors px-[8px]" data-tooltip-id="tooltip" data-tooltip-content={t('insert_media', 'Insert media')}
                >
                  <div className="flex gap-[8px] items-center">
                    <div>
                      <InsertMediaIcon className="mobile:w-[20px] mobile:h-[20px]" />
                    </div>
                    <div className="text-[12px] font-[500] maxMedia:hidden block">
                      {t('insert_media', 'Insert media')}
                    </div>
                  </div>
                </div>
                <div
                  onClick={designMedia}
                  className="cursor-pointer h-[32px] rounded-[8px] justify-center items-center flex text-post0-muted hover:text-post0-ink hover:bg-post0-hover transition-colors px-[8px] mobile:hidden"
                >
                  <div className="flex gap-[5px] items-center">
                    <div>
                      <DesignMediaIcon />
                    </div>
                    <div className="text-[12px] font-[500] iconBreak:hidden block">
                      {t('design_media', 'Design media')}
                    </div>
                  </div>
                </div>

                {!insertInContent && (
                  <ThirdPartyMedia allData={allData} onChange={changeMedia} />
                )}

                {!!user?.tier?.ai && (
                  <>
                    <AiImage value={text} onChange={aiImageGenerated} />
                    {!insertInContent && (
                      <AiVideo value={text} onChange={changeMedia} />
                    )}
                  </>
                )}
              </div>
            )}
            {!mediaNotAvailable && (
              <div
                className={clsx(
                  'text-newColColor h-full flex items-center mobile:shrink-0 mobile:self-center mobile:px-[4px]',
                  !toolBar && 'mobile:hidden'
                )}
              >
                <VerticalDividerIcon />
              </div>
            )}
            {!!toolBar && (
              <div className="flex py-[10px] mobile:py-0 mobile:shrink-0 b2 items-center gap-[4px]">
                {toolBar}
              </div>
            )}
            {!!toolBar && (
              <div className="hidden mobile:block sticky end-0 shrink-0 w-[40px] pointer-events-none bg-gradient-to-l rtl:bg-gradient-to-r from-newBgColorInner" />
            )}
          </div>
          {toolBarEnd}
          {information && (
            <div className="flex-1 justify-end flex py-[10px] mobile:hidden b2 items-center gap-[4px]">
              {information}
            </div>
          )}
        </div>
      </div>
      <div className="text-[12px] text-red-400">{error}</div>
    </>
  );
};
export const MediaComponent: FC<{
  label: string;
  description: string;
  value?: {
    path: string;
    id: string;
  };
  name: string;
  onChange: (event: {
    target: {
      name: string;
      value?: {
        id: string;
        path: string;
      };
    };
  }) => void;
  type?: 'image' | 'video';
  width?: number;
  height?: number;
}> = (props) => {
  const t = useT();

  const { name, type, label, description, onChange, value, width, height } =
    props;
  const { getValues } = useSettings();
  const user = useUser();
  useEffect(() => {
    const settings = getValues()[props.name];
    if (settings) {
      setCurrentMedia(settings);
    }
  }, []);
  const [currentMedia, setCurrentMedia] = useState(value);
  const modals = useModals();
  const mediaDirectory = useMediaDirectory();

  const showDesignModal = useCallback(() => {
    modals.openModal({
      title: t('media_editor', 'Media Editor'),
      askClose: false,
      closeOnEscape: true,
      fullScreen: true,
      size: 'calc(100% - 80px)',
      height: 'calc(100% - 80px)',
      children: (close) => (
        <Polonto
          width={width}
          height={height}
          setMedia={changeMedia}
          closeModal={close}
        />
      ),
    });
  }, [t]);
  const changeMedia = useCallback((m: { path: string; id: string }[]) => {
    setCurrentMedia(m[0]);
    onChange({
      target: {
        name,
        value: m[0],
      },
    });
  }, []);
  const showModal = useCallback(() => {
    modals.openModal({
      title: t('media_library', 'Media Library'),
      askClose: false,
      closeOnEscape: true,
      fullScreen: true,
      size: mediaLibrarySize(),
      height: mediaLibrarySize(),
      children: (close) => (
        <MediaBox setMedia={changeMedia} closeModal={close} type={type} />
      ),
    });
  }, [t]);
  const clearMedia = useCallback(() => {
    setCurrentMedia(undefined);
    onChange({
      target: {
        name,
        value: undefined,
      },
    });
  }, [value]);
  return (
    <div className="flex flex-col gap-[8px]">
      <div className="text-[14px]">{label}</div>
      <div className="text-[12px]">{description}</div>
      {!!currentMedia && (
        <div className="my-[20px] cursor-pointer w-[200px] h-[200px] border-2 border-tableBorder">
          <img
            className="w-full h-full object-cover"
            src={currentMedia.path}
            onClick={() => window.open(mediaDirectory.set(currentMedia.path))}
          />
        </div>
      )}
      <div className="flex gap-[5px]">
        <Button onClick={showModal}>{t('select', 'Select')}</Button>
        <Button
          onClick={showDesignModal}
          className="!bg-customColor45 mobile:hidden"
        >
          {t('editor', 'Editor')}
        </Button>
        <Button secondary={true} onClick={clearMedia}>
          {t('clear', 'Clear')}
        </Button>
      </div>
    </div>
  );
};
