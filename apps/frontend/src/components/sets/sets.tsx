'use client';
import { trackSetting } from '../settings/settings-events';
import 'reflect-metadata';

import React, { FC, useCallback, useState } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { Button } from '@post0/react/form/button';
import { Input } from '@post0/react/form/input';
import { useToaster } from '@post0/react/toaster/toaster';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { AddEditModal } from '@post0/frontend/components/new-launch/add.edit.modal';
import { newDayjs } from '@post0/frontend/components/layout/set.timezone';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import {
  ModalActions,
  RowButton,
  SettingsCard,
  SettingsEmpty,
  SettingsHeader,
  SettingsRow,
} from '@post0/frontend/components/design/primitives';

const SaveSetModal: FC<{
  postData: any;
  initialValue?: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}> = ({ postData, onSave, onCancel, initialValue }) => {
  const [name, setName] = useState(initialValue);
  const t = useT();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      onSave(name.trim());
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col">
      <Input
        label="Template name"
        translationKey="label_set_name"
        name="setName"
        value={name}
        disableForm={true}
        onChange={(e) => setName(e.target.value)}
        placeholder="Enter a template name"
        autoFocus
      />
      <ModalActions>
        <Button type="button" secondary onClick={onCancel}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button type="submit" className="font-[600]" disabled={!name.trim()}>
          {t('save', 'Save')}
        </Button>
      </ModalActions>
    </form>
  );
};

export const Sets: FC = () => {
  const fetch = useFetch();
  const user = useUser();
  const modal = useModals();
  const toaster = useToaster();
  const t = useT();

  const load = useCallback(async (path: string) => {
    return (await (await fetch(path)).json()).integrations;
  }, []);

  const { isLoading, data: integrations } = useSWR('/integrations/list', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
    fallbackData: [],
  });

  const list = useCallback(async () => {
    return (await fetch('/sets')).json();
  }, []);

  const { data, mutate } = useSWR('sets', list, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });

  const addSet = useCallback(
    (params?: { id?: string; name?: string; content?: string }) => () => {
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
            allIntegrations={integrations.map((p: any) => ({
              ...p,
            }))}
            {...(params?.id ? { set: JSON.parse(params.content) } : {})}
            addEditSets={(data) => {
              modal.openModal({
                title: t('save_as_set', 'Save as template'),
                children: (
                  <SaveSetModal
                    initialValue={params?.name || ''}
                    postData={data}
                    onSave={async (name: string) => {
                      try {
                        const response = await fetch('/sets', {
                          method: 'POST',
                          body: JSON.stringify({
                            ...(params?.id ? { id: params.id } : {}),
                            name,
                            content: JSON.stringify(data),
                          }),
                        });
                        if (!response.ok) throw new Error('Template save failed');
                        trackSetting('sets', 'saved');
                        modal.closeAll();
                        mutate();
                        toaster.show('Template saved successfully', 'success');
                      } catch (error) {
                        toaster.show('Failed to save template', 'warning');
                      }
                    }}
                    onCancel={() => modal.closeAll()}
                  />
                ),
              });
            }}
            reopenModal={() => {}}
            mutate={() => {}}
            integrations={integrations}
            date={newDayjs()}
          />
        ),
        title: ``,
      });
    },
    [integrations, t]
  );

  const deleteSet = useCallback(
    (data: any) => async () => {
      if (await deleteDialog(`Are you sure you want to delete ${data.name}?`)) {
        await fetch(`/sets/${data.id}`, {
          method: 'DELETE',
        });
        mutate();
        toaster.show('Template deleted successfully', 'success');
      }
    },
    []
  );

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('sets', 'Post templates')}
        count={data?.length || 0}
        description={t(
          'sets_description',
          'Reuse channels, settings and content when you start a post.'
        )}
        action={
          <Button onClick={addSet()} className="font-[600]">
            {t('add_a_set', 'Add template')}
          </Button>
        }
      />
      {data?.length ? (
        <SettingsCard>
          {data.map((p: any) => (
            <SettingsRow key={p.id} label={p.name} stack>
              <div className="flex gap-[8px]">
                <RowButton onClick={addSet(p)}>{t('edit', 'Edit')}</RowButton>
                <RowButton onClick={deleteSet(p)}>
                  {t('delete', 'Delete')}
                </RowButton>
              </div>
            </SettingsRow>
          ))}
        </SettingsCard>
      ) : (
        <SettingsEmpty>{t('no_sets_yet', 'No post templates yet')}</SettingsEmpty>
      )}
    </div>
  );
};
