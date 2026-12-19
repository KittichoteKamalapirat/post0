import { trackSetting } from '../settings/settings-events';
import React, { FC, useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { fromUtc } from '@post0/frontend/components/layout/set.timezone';
import { useCalendar } from '@post0/frontend/components/launches/calendar.context';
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
        {t('choose_set_or_continue', 'Choose a template or start from scratch.')}
      </div>

      <div className="flex flex-col gap-2 max-h-60 overflow-y-auto">
        {sets.map((set) => (
          <div
            key={set.id}
            onClick={() => {
              trackSetting('sets', 'used');
              onSelect(set);
            }}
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
          {t('continue_without_set', 'Start from scratch')}
        </button>
      </div>
    </div>
  );
};

// secondary: an outline pill, for where the page already has its black New post
export const NewPost: FC<{ compact?: boolean; secondary?: boolean }> = ({
  compact,
  secondary,
}) => {
  const fetch = useFetch();
  const modal = useModals();
  const { integrations, reloadCalendarView, sets, selectedChannels } = useCalendar();
  const t = useT();

  const createAPost = useCallback(async () => {
    const date = (await (await fetch('/posts/find-slot')).json()).date;

    const set: any = !sets.length
      ? undefined
      : await new Promise((resolve) => {
          modal.openModal({
            title: t('select_set', 'Choose a template'),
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
