import React, { FC, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { fromUtc } from '@post0/frontend/components/layout/set.timezone';
import {
  useCalendar,
  usePostsListHead,
} from '@post0/frontend/components/launches/calendar.context';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { AddEditModal } from '@post0/frontend/components/new-launch/add.edit.modal';
import { ModalWrapperComponent } from '@post0/frontend/components/new-launch/modal.wrapper.component';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';

// The sets to start a post from, or to continue without one
export const SetSelectionModal: FC<{
  sets: any[];
  onSelect: (set: any) => void;
  onContinueWithoutSet: () => void;
}> = ({ sets, onSelect, onContinueWithoutSet }) => {
  const t = useT();

  return (
    <div className="flex flex-col gap-4">
      <div className="text-lg font-medium">
        {t('choose_set_or_continue', 'Choose a set or continue without one')}
      </div>

      <div className="flex flex-col gap-2 max-h-60 overflow-y-auto">
        {sets.map((set) => (
          <div
            key={set.id}
            onClick={() => onSelect(set)}
            className="p-3 border border-tableBorder rounded-lg cursor-pointer hover:transition-colors"
          >
            <div className="font-medium">{set.name}</div>
            {set.description && (
              <div className="text-sm text-gray-400 mt-1">
                {set.description}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex gap-2 pt-2 border-t border-tableBorder">
        <button
          onClick={onContinueWithoutSet}
          className="flex-1 px-4 py-2 text-textColor rounded-lg hover:transition-colors"
        >
          {t('continue_without_set', 'Continue without set')}
        </button>
      </div>
    </div>
  );
};

// Opens the composer on the next free slot
export const useNewPost = () => {
  const fetch = useFetch();
  const modal = useModals();
  const { integrations, reloadCalendarView, sets, selectedChannels } = useCalendar();
  const t = useT();

  const createAPost: () => Promise<void> = useCallback(async () => {
    const date = (await (await fetch('/posts/find-slot')).json()).date;

    const set: any = !sets.length
      ? undefined
      : await new Promise((resolve) => {
          modal.openModal({
            title: t('select_set', 'Select a Set'),
            closeOnClickOutside: true,
            closeOnEscape: true,
            withCloseButton: false,
            onClose: () => resolve('exit'),
            classNames: {
              modal: 'text-textColor',
            },
            children: (
              <SetSelectionModal
                sets={sets}
                onSelect={(selectedSet) => {
                  resolve(selectedSet);
                  modal.closeAll();
                }}
                onContinueWithoutSet={() => {
                  resolve(undefined);
                  modal.closeAll();
                }}
              />
            ),
          });
        });

    if (set === 'exit') return;

    modal.openModal({
      id: 'add-edit-modal',
      closeOnClickOutside: false,
      removeLayout: true,
      closeOnEscape: false,
      withCloseButton: false,
      fullScreen: true,
      classNames: {
        modal: 'w-[100%] max-w-[1400px] text-textColor',
      },
      children: (
        <AddEditModal
          selectedChannels={!set && selectedChannels?.length ? selectedChannels : undefined}
          allIntegrations={integrations.map((p) => ({
            ...p,
          }))}
          {...(set?.content ? { set: JSON.parse(set.content) } : {})}
          reopenModal={createAPost}
          mutate={reloadCalendarView}
          integrations={integrations}
          date={fromUtc(date)}
        />
      ),
      size: '80%',
      title: ``,
    });
  }, [integrations, sets, selectedChannels]);

  return createAPost;
};

// secondary: an outline pill, for where the page already has its black New post
export const NewPost: FC<{ compact?: boolean; secondary?: boolean }> = ({
  compact,
  secondary,
}) => {
  const createAPost = useNewPost();
  const t = useT();

  return (
    <button
      type="button"
      onClick={createAPost}
      className={clsx(
        'flex',
        secondary ? pillOutlineClassName : pillPrimaryClassName,
        compact
          ? 'h-[40px] ps-[12px] pe-[14px] text-[13px] gap-[4px] shrink-0'
          : secondary
          ? 'h-[40px] px-[18px] text-[14px] gap-[6px]'
          : 'w-full h-[40px] px-[16px] text-[14px] gap-[6px]'
      )}
    >
      <span
        className={clsx(
          'leading-none',
          compact ? 'text-[16px]' : 'text-[17px]'
        )}
      >
        +
      </span>
      {t('new_post', 'New post')}
    </button>
  );
};

// Setup ends on /launches?newPost=true, which opens the composer once
export const OpenNewPost: FC = () => {
  const search = useSearchParams();
  const router = useRouter();
  const createAPost = useNewPost();
  const opened = useRef(false);
  const wanted = search.get('newPost') === 'true';

  useEffect(() => {
    if (!wanted) {
      opened.current = false;
      return;
    }
    if (opened.current) {
      return;
    }
    opened.current = true;
    router.replace('/launches');
    createAPost();
  }, [wanted, router, createAPost]);

  return null;
};

// A channel is connected but nothing was ever posted, scheduled or drafted
export const FirstPost: FC = () => {
  const t = useT();
  const { customer, posts, loading } = useCalendar();
  const { data: scheduled } = usePostsListHead('scheduled', customer);
  const { data: draft } = usePostsListHead('draft', customer);
  const { data: published } = usePostsListHead('published', customer);

  if (
    customer ||
    loading ||
    posts.length ||
    [scheduled, draft, published].some((list) => list?.total !== 0)
  ) {
    return null;
  }

  return (
    <div className="flex items-center gap-[16px] p-[16px] rounded-[12px] bg-white border border-post0-line mobile:flex-col mobile:items-stretch">
      <div className="flex-1 min-w-0">
        <div className="text-[15px] font-[600]">
          {t('make_your_first_post', 'Make your first post')}
        </div>
        <div className="mt-[2px] text-[13px] leading-[1.4] text-post0-muted">
          {t(
            'first_post_hint',
            'Pick a video and a time, and it goes out on its own.'
          )}
        </div>
      </div>
      <NewPost secondary />
    </div>
  );
};

// On phones the sidebar is gone, so New post sits in the page header beside
// the notifications bell, the way native apps put their primary action in
// the top bar.
export const HeaderNewPost: FC = () => {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setTarget(document.getElementById('app-shell-actions'));
  }, []);
  if (!target) {
    return null;
  }
  return createPortal(<NewPost compact />, target);
};
