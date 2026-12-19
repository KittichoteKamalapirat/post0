'use client';

import { FC, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark } from 'lucide-react';
import { useDebounce } from 'use-debounce';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { useIntegrationList } from '@post0/frontend/components/launches/helpers/use.integration.list';
import { Integrations } from '@post0/frontend/components/launches/calendar.context';
import {
  pillOutlineClassName,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import {
  extractUrl,
  Inspiration,
  InspirationFilters,
  isFiltered,
} from '@post0/frontend/components/inspiration/inspiration.types';
import { useInspirationBoard } from '@post0/frontend/components/inspiration/use.inspiration.board';
import { useInspirationSelection } from '@post0/frontend/components/inspiration/use.inspiration.selection';
import { useVideoName } from '@post0/frontend/components/inspiration/inspiration.cover';
import { InspirationCard } from '@post0/frontend/components/inspiration/inspiration.card';
import { InspirationDetail } from '@post0/frontend/components/inspiration/inspiration.detail';
import { InspirationFilterBar } from '@post0/frontend/components/inspiration/inspiration.filters';
import {
  PasteLink,
  PasteMessage,
} from '@post0/frontend/components/inspiration/inspiration.paste';
import { SelectionBar } from '@post0/frontend/components/inspiration/inspiration.selection.bar';
import { RemovedBar } from '@post0/frontend/components/inspiration/inspiration.removed.bar';

const gridClassName =
  'grid grid-cols-[repeat(auto-fill,minmax(208px,1fr))] gap-x-[20px] gap-y-[28px] mobile:grid-cols-[repeat(auto-fill,minmax(140px,1fr))] mobile:gap-x-[12px] mobile:gap-y-[24px]';

const Notice: FC<{ title: string; body?: string; children?: ReactNode }> = ({
  title,
  body,
  children,
}) => (
  <div className="flex flex-col items-center gap-[10px] px-[16px] py-[56px] text-center">
    <div className="w-[56px] h-[56px] rounded-full bg-post0-fill text-post0-muted flex items-center justify-center">
      <Bookmark size={22} aria-hidden />
    </div>
    <div className="text-[16px] font-[700] text-post0-ink">{title}</div>
    {!!body && (
      <p className="max-w-[360px] text-[14px] leading-[1.45] text-post0-muted">
        {body}
      </p>
    )}
    {children}
  </div>
);

export const InspirationBoard: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const modals = useModals();
  const videoName = useVideoName();
  const { data: integrations } = useIntegrationList();
  const channels: Integrations[] = integrations ?? [];
  const channelsById = useMemo(
    () => new Map(channels.map((channel) => [channel.id, channel])),
    [integrations]
  );

  const [platform, setPlatform] = useState<string | null>(null);
  const [unused, setUnused] = useState(false);
  const [channelId, setChannelId] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [search] = useDebounce(searchText.trim(), 300);
  const filters: InspirationFilters = { platform, unused, channelId, search };
  const filtered = isFiltered(filters) || searchText.trim() !== '';

  const board = useInspirationBoard(filters);
  const selection = useInspirationSelection(board.items);

  const [link, setLink] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<PasteMessage | null>(null);
  const [removedId, setRemovedId] = useState<string | null>(null);

  const dismissRemoved = useCallback(() => setRemovedId(null), []);

  const clearFilters = () => {
    setPlatform(null);
    setUnused(false);
    setChannelId(null);
    setSearchText('');
  };

  const save = async () => {
    const url = extractUrl(link);
    if (!url) {
      setMessage({
        tone: 'error',
        text: t('inspiration_not_a_link', 'That does not look like a link.'),
      });
      return;
    }
    setSaving(true);
    setMessage(null);
    setRemovedId(null);
    const outcome = await board.save(url);
    setSaving(false);
    if (outcome.kind === 'saved') {
      setLink('');
      // a filter could hide the new card, so the list starts over unfiltered
      clearFilters();
    } else if (outcome.kind === 'duplicate') {
      setMessage({
        tone: 'info',
        text: t('inspiration_already_saved', 'You already saved this one.'),
      });
    } else {
      setMessage({
        tone: 'error',
        text:
          outcome.message ??
          t('inspiration_save_failed', 'Could not save that link. Try again.'),
      });
    }
  };

  const restore = async (id: string) => {
    setRemovedId(null);
    if (!(await board.restore(id))) {
      toaster.show(
        t('inspiration_restore_failed', 'Could not bring that video back.'),
        'warning'
      );
    }
  };

  const remove = async (item: Inspiration) => {
    if (!(await board.remove(item.id))) {
      toaster.show(
        t('inspiration_remove_failed', 'Could not remove that video.'),
        'warning'
      );
      return;
    }
    selection.drop(item.id);
    setRemovedId(item.id);
  };

  const open = (item: Inspiration) =>
    modals.openModal({
      title: (
        <span className="line-clamp-3 [overflow-wrap:anywhere]">
          {videoName(item)}
        </span>
      ),
      size: 780,
      children: (close) => (
        <InspirationDetail
          item={item}
          close={close}
          onChange={(patch) => board.update(item.id, patch)}
          onRemove={() => {
            close();
            void remove(item);
          }}
        />
      ),
    });

  // The button that loads the next page also does it on its own once it
  // scrolls near the screen.
  const more = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const target = more.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => entries.some((entry) => entry.isIntersecting) && board.loadMore(),
      { rootMargin: '400px' }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [board.hasMore, board.loadMore]);

  const empty = board.items.length === 0 && !board.isLoading && !board.failed;

  return (
    <div className="flex-1 min-w-0 flex flex-col gap-[16px]">
      <PasteLink
        value={link}
        saving={saving}
        message={message}
        onChange={(value) => {
          setLink(value);
          setMessage(null);
        }}
        onSubmit={() => void save()}
      />
      {removedId && (
        <RemovedBar
          key={removedId}
          lifted={selection.selected.length > 0}
          onUndo={() => void restore(removedId)}
          onDismiss={dismissRemoved}
        />
      )}
      <InspirationFilterBar
        filters={{ platform, unused, channelId }}
        search={searchText}
        channels={channels}
        onPlatform={setPlatform}
        onUnused={setUnused}
        onChannel={setChannelId}
        onSearch={setSearchText}
      />
      {board.failed && (
        <div
          role="alert"
          className="flex items-center gap-[12px] text-[14px] text-post0-muted"
        >
          {t('inspiration_load_failed', 'Could not load your saved videos.')}
          <button
            type="button"
            onClick={() => void board.retry()}
            className={`${pillOutlineClassName} inline-flex h-[34px] px-[14px] text-[13px]`}
          >
            {t('try_again', 'Try again')}
          </button>
        </div>
      )}
      {board.isLoading && board.items.length === 0 && (
        <div className={gridClassName} aria-busy="true">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((tile) => (
            <Skeleton key={tile} className="aspect-[4/5] rounded-[12px]" />
          ))}
        </div>
      )}
      {empty &&
        (filtered ? (
          <Notice
            title={t('inspiration_no_matches', 'No matches')}
            body={t('inspiration_no_matches_body', 'Try another filter or search.')}
          >
            <button
              type="button"
              onClick={clearFilters}
              className={`${pillOutlineClassName} inline-flex h-[34px] px-[14px] text-[13px]`}
            >
              {t('inspiration_clear_filters', 'Clear filters')}
            </button>
          </Notice>
        ) : (
          <Notice
            title={t('inspiration_empty_title', 'Nothing saved yet')}
            body={t(
              'inspiration_empty_body',
              'Paste a link above, or use the share sheet on your phone to send a video to Post0.'
            )}
          />
        ))}
      {board.items.length > 0 && (
        <ul className={gridClassName}>
          {board.items.map((item) => (
            <InspirationCard
              key={item.id}
              item={item}
              channels={channelsById}
              selected={selection.isSelected(item.id)}
              onOpen={() => open(item)}
              onToggle={() => selection.toggle(item)}
            />
          ))}
        </ul>
      )}
      {board.hasMore && (
        <button
          ref={more}
          type="button"
          disabled={board.loadingMore}
          onClick={board.loadMore}
          className={`${pillOutlineClassName} inline-flex self-center h-[40px] px-[20px] text-[14px]`}
        >
          {board.loadingMore
            ? t('loading', 'Loading')
            : t('inspiration_load_more', 'Load more')}
        </button>
      )}
      {selection.selected.length > 0 && (
        <>
          <div className="h-[64px] shrink-0" aria-hidden />
          <SelectionBar
            count={selection.selected.length}
            copyState={selection.copyState}
            onClear={selection.clear}
            onCopy={() => void selection.copy()}
          />
        </>
      )}
    </div>
  );
};
