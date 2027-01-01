'use client';

import { useCallback } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { fromUtc } from '@post0/frontend/components/layout/set.timezone';
import { useAddProvider } from '@post0/frontend/components/launches/add.provider.component';
import { useIntegrationList } from '@post0/frontend/components/launches/helpers/use.integration.list';
import {
  AddEditModal,
  AddEditModalProps,
} from '@post0/frontend/components/new-launch/add.edit.modal';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';

// Opens the composer on the next free slot, filled with what another page made
export const useOpenComposer = () => {
  const fetch = useFetch();
  const modals = useModals();
  const t = useT();
  const toaster = useToaster();
  const { data, mutate } = useIntegrationList();
  const addChannel = useAddProvider(() => void mutate());

  const compose: (
    values: NonNullable<AddEditModalProps['onlyValues']>,
    onSaved?: AddEditModalProps['onSaved']
  ) => Promise<void> = useCallback(
    async (values, onSaved) => {
      // the composer shows nothing without a channel
      const integrations = data?.length ? data : await mutate();
      if (!integrations?.length) {
        toaster.show(
          t('create_connect_first', 'Connect a channel to post to first'),
          'warning'
        );
        return addChannel();
      }
      const { date } = await (await fetch('/posts/find-slot')).json();

      modals.openModal({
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
            integrations={integrations}
            allIntegrations={integrations}
            onlyValues={values}
            onSaved={onSaved}
            date={fromUtc(date)}
            mutate={() => {}}
            reopenModal={() => compose(values, onSaved)}
          />
        ),
        size: '80%',
        title: '',
      });
    },
    [data, modals]
  );

  return compose;
};
