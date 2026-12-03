import React, { FC, useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { fromUtc } from '@post0/frontend/components/layout/set.timezone';
import { useCalendar } from '@post0/frontend/components/launches/calendar.context';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { SetSelectionModal } from '@post0/frontend/components/launches/calendar';
import { AddEditModal } from '@post0/frontend/components/new-launch/add.edit.modal';
import { ModalWrapperComponent } from '@post0/frontend/components/new-launch/modal.wrapper.component';

export const NewPost: FC<{ compact?: boolean }> = ({ compact }) => {
  const fetch = useFetch();
  const modal = useModals();
  const { integrations, reloadCalendarView, sets } = useCalendar();
  const t = useT();

  const createAPost = useCallback(async () => {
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
      askClose: true,
      fullScreen: true,
      classNames: {
        modal: 'w-[100%] max-w-[1400px] text-textColor',
      },
      children: (
        <AddEditModal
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
  }, [integrations, sets]);
  return (
    <button
      type="button"
      onClick={createAPost}
      className={clsx(
        'rounded-full bg-post0-ink text-white font-[600] flex justify-center items-center outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-post0-ink focus-visible:ring-offset-2',
        compact
          ? 'h-[32px] ps-[10px] pe-[12px] text-[13px] gap-[4px] shrink-0'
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
