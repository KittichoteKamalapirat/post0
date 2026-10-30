'use client';

import { FC, useCallback } from 'react';
import {
  SelectedIntegrations,
  useLaunchStore,
} from '@gitroom/frontend/components/new-launch/store';
import clsx from 'clsx';
import SafeImage from '@gitroom/react/helpers/safe.image';
import { useShallow } from 'zustand/react/shallow';
import { GlobalIcon } from '@gitroom/frontend/components/ui/icons';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Integrations } from '@gitroom/frontend/components/launches/calendar.context';
import { platformIcon } from '@gitroom/frontend/components/design/primitives';
import {
  useDecisionModal,
  useModals,
} from '@gitroom/frontend/components/layout/new-modal';

export const SelectCurrent: FC = () => {
  const modals = useDecisionModal();
  const {
    selectedIntegrations,
    current,
    setCurrent,
    locked,
    setHide,
    addOrRemoveSelectedIntegration,
  } = useLaunchStore(
    useShallow((state) => ({
      selectedIntegrations: state.selectedIntegrations,
      addOrRemoveSelectedIntegration: state.addOrRemoveSelectedIntegration,
      current: state.current,
      setCurrent: state.setCurrent,
      locked: state.locked,
      setHide: state.setHide,
    }))
  );

  const removeSocial = useCallback(
    (sIntegration: Integrations) => async (e: any) => {
      e.stopPropagation();
      e.preventDefault();
      const open = await modals.open({
        title: 'Remove Social Account',
        description:
          'Are you sure you want to remove this social from scheduling?',
      });

      if (!open) {
        return;
      }

      addOrRemoveSelectedIntegration(sIntegration, {});
    },
    []
  );

  const t = useT();
  const tabClassName = (selected: boolean) =>
    clsx(
      'relative shrink-0 w-[44px] h-[44px] rounded-full flex items-center justify-center cursor-pointer bg-white border border-[var(--post0-hair)] transition-shadow',
      selected &&
        'ring-2 ring-[var(--post0-ink)] ring-offset-2 ring-offset-[var(--post0-canvas)]'
    );

  return (
    <div
      className={clsx(
        'select-none flex gap-[10px] w-full overflow-x-auto px-[4px] pt-[6px] pb-[6px] scrollbar scrollbar-thumb-tableBorder scrollbar-track-transparent',
        locked && 'opacity-50 pointer-events-none'
      )}
    >
      <div
        role="button"
        aria-label={t('global_edit', 'Global edit')}
        aria-pressed={current === 'global'}
        onClick={() => {
          setHide(true);
          setCurrent('global');
        }}
        className={clsx(
          tabClassName(current === 'global'),
          current === 'global'
            ? 'text-[var(--post0-ink)]'
            : 'text-[var(--post0-muted)]'
        )}
      >
        <GlobalIcon />
      </div>
      {selectedIntegrations.map(({ integration }) => (
        <div
          role="button"
          aria-label={integration.name}
          aria-pressed={current === integration.id}
          onClick={() => {
            setHide(true);
            setCurrent(integration.id);
          }}
          key={integration.id}
          className={tabClassName(current === integration.id)}
        >
          <div
            onClick={removeSocial(integration)}
            className="absolute z-20 justify-center items-center flex w-[14px] h-[14px] -top-[3px] -start-[3px] bg-[var(--post0-accent)] rounded-full text-white text-[9px] leading-none ring-2 ring-[var(--post0-canvas)]"
          >
            ×
          </div>
          <IsGlobal id={integration.id} />
          <div
            {...{
              'data-tooltip-id': 'tooltip',
              'data-tooltip-content': integration.name,
            }}
            className="relative w-full h-full rounded-full flex justify-center items-center"
          >
            <SafeImage
              src={integration.picture || '/no-picture.jpg'}
              className="rounded-full w-[34px] h-[34px] min-w-[34px]"
              alt={integration.identifier}
              width={34}
              height={34}
              onError={(e) => {
                e.currentTarget.src = '/no-picture.jpg';
                e.currentTarget.srcset = '/no-picture.jpg';
              }}
            />
            <SafeImage
              src={platformIcon(integration.identifier)}
              className="min-w-[14px] min-h-[14px] rounded-[3px] absolute z-10 bottom-[1px] end-[1px] ring-2 ring-white"
              alt={integration.identifier}
              width={14}
              height={14}
            />
          </div>
        </div>
      ))}
    </div>
  );
};

export const IsGlobal: FC<{ id: string }> = ({ id }) => {
  const t = useT();
  const { isInternal } = useLaunchStore(
    useShallow((state) => ({
      isInternal: !!state.internal.find((p) => p.integration.id === id),
    }))
  );

  if (!isInternal) {
    return null;
  }

  return (
    <div
      data-tooltip-id="tooltip"
      data-tooltip-content={t(
        'no_longer_global_mode',
        'No longer in global mode'
      )}
      className="w-[10px] h-[10px] bg-[var(--post0-accent)] -top-[1px] -end-[1px] absolute rounded-full ring-2 ring-[var(--post0-canvas)] z-20"
    />
  );
};
