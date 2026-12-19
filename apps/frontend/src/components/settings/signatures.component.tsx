import { trackSetting } from '../settings/settings-events';
import React, { FC, useCallback } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { Button } from '@post0/react/form/button';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { array, boolean, object, string } from 'yup';
import { FormProvider, useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { CopilotTextarea } from '@copilotkit/react-textarea';
import { useToaster } from '@post0/react/toaster/toaster';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import {
  fieldTextareaClassName,
  ModalActions,
  RowButton,
  SettingsCard,
  SettingsEmpty,
  SettingsHeader,
  SettingsRow,
  Switch,
} from '@post0/frontend/components/design/primitives';
export const SignaturesComponent: FC<{
  appendSignature?: (value: string) => void;
}> = (props) => {
  const { appendSignature } = props;
  const fetch = useFetch();
  const modal = useModals();
  const toaster = useToaster();
  const t = useT();
  const load = useCallback(async () => {
    return (await fetch('/signatures')).json();
  }, []);
  const { data, mutate } = useSWR('signatures', load);
  const addSignature = useCallback(
    (data?: any) => () => {
      modal.openModal({
        title: data
          ? t('top_title_edit_signature', 'Edit caption')
          : t('top_title_add_signature', 'Add caption'),
        withCloseButton: true,
        children: <AddOrRemoveSignature data={data} reload={mutate} />,
      });
    },
    [mutate, t]
  );

  const deleteSignature = useCallback(
    (data: any) => async () => {
      if (
        await deleteDialog(
          t(
            'are_you_sure_you_want_to_delete',
            `Are you sure you want to delete?`,
            { name: data.content.slice(0, 15) + '...' }
          )
        )
      ) {
        await fetch(`/signatures/${data.id}`, {
          method: 'DELETE',
        });
        mutate();
        toaster.show('Caption deleted successfully', 'success');
      }
    },
    []
  );

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={appendSignature ? undefined : t('signatures', 'Saved captions')}
        description={t(
          'you_can_add_signatures_to_your_account_to_be_used_in_your_posts',
          'Save text or hashtags to reuse in posts. You can also add them to new posts automatically.'
        )}
        action={
          <Button onClick={addSignature()} className="font-[600]">
            {t('add_a_signature', 'Add caption')}
          </Button>
        }
      />
      {data?.length ? (
        <SettingsCard>
          {data.map((p: any) => (
            <SettingsRow
              key={p.id}
              label={
                <span className="block truncate">
                  {p.content.length > 60
                    ? p.content.slice(0, 60) + '...'
                    : p.content}
                </span>
              }
              description={
                p.autoAdd
                  ? t('signature_auto_added', 'Added to new posts automatically')
                  : undefined
              }
              stack
            >
              <div className="flex gap-[8px]">
                {!!appendSignature && (
                  <RowButton onClick={() => {
                    appendSignature(p.content);
                    trackSetting('signatures', 'used');
                  }}>
                    {t('use_signature', 'Insert caption')}
                  </RowButton>
                )}
                <RowButton onClick={addSignature(p)}>
                  {t('edit', 'Edit')}
                </RowButton>
                <RowButton onClick={deleteSignature(p)}>
                  {t('delete', 'Delete')}
                </RowButton>
              </div>
            </SettingsRow>
          ))}
        </SettingsCard>
      ) : (
        <SettingsEmpty>
          {t('no_signatures_yet', 'No saved captions yet')}
        </SettingsEmpty>
      )}
    </div>
  );
};
const details = object().shape({
  content: string().required(),
  autoAdd: boolean().required(),
});
const AddOrRemoveSignature: FC<{
  data?: any;
  reload: () => void;
}> = (props) => {
  const { data, reload } = props;
  const toast = useToaster();
  const fetch = useFetch();
  const form = useForm({
    resolver: yupResolver(details),
    values: {
      content: data?.content || '',
      autoAdd: data?.autoAdd || false,
    },
  });
  const text = form.watch('content');
  const autoAdd = form.watch('autoAdd');
  const modal = useModals();
  const callBack = useCallback(
    async (values: any) => {
      const response = await fetch(data?.id ? `/signatures/${data.id}` : '/signatures', {
        method: data?.id ? 'PUT' : 'POST',
        body: JSON.stringify(values),
      });
      if (!response.ok) {
        toast.show('Could not save caption', 'warning');
        return;
      }
      trackSetting('signatures', 'saved');
      toast.show(
        data?.id
          ? 'Caption updated successfully'
          : 'Caption added successfully',
        'success'
      );
      modal.closeCurrent();
      reload();
    },
    [data, modal]
  );

  const t = useT();

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(callBack)}>
        <div className="relative flex gap-[16px] flex-col flex-1">
          <CopilotTextarea
            disableBranding={true}
            className={fieldTextareaClassName}
            value={text}
            onChange={(e) => {
              form.setValue('content', e.target.value, {
                shouldValidate: true,
              });
            }}
            placeholder={t(
              'write_your_signature_placeholder',
              'Write your caption…'
            )}
            autosuggestionsConfig={{
              textareaPurpose: `Assist me in writing social media signature`,
              chatApiConfigs: {},
            }}
          />
          <SettingsCard>
            <SettingsRow
              label={t('auto_add_signature', 'Add to new posts automatically')}
            >
              <Switch
                on={!!autoAdd}
                label={t('auto_add_signature', 'Add to new posts automatically')}
                onChange={() => form.setValue('autoAdd', !autoAdd)}
              />
            </SettingsRow>
          </SettingsCard>
          <ModalActions>
            <Button type="button" secondary onClick={() => modal.closeCurrent()}>
              {t('cancel', 'Cancel')}
            </Button>
            <Button
              type="submit"
              className="font-[600]"
              disabled={!text?.trim()}
            >
              {t('save', 'Save')}
            </Button>
          </ModalActions>
        </div>
      </form>
    </FormProvider>
  );
};
