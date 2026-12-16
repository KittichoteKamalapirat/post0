'use client';

import { trackSetting } from '../settings/settings-events';
import React, { FC, useCallback, useState } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import useSWR from 'swr';
import { Button } from '@post0/react/form/button';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { Input } from '@post0/react/form/input';
import { FormProvider, useForm } from 'react-hook-form';
import { array, boolean, object, string } from 'yup';
import { yupResolver } from '@hookform/resolvers/yup';
import { Select } from '@post0/react/form/select';
import { PickPlatforms } from '@post0/frontend/components/launches/helpers/pick.platform.component';
import { useToaster } from '@post0/react/toaster/toaster';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import { CopilotTextarea } from '@copilotkit/react-textarea';
import { useT } from '@post0/react/translation/get.transation.service.client';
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
export const Autopost: FC = () => {
  const fetch = useFetch();
  const t = useT();
  const modal = useModals();
  const toaster = useToaster();
  const list = useCallback(async () => {
    return (await fetch('/autopost')).json();
  }, []);
  const { data, mutate } = useSWR('autopost', list);
  const addWebhook = useCallback(
    (data?: any) => () => {
      modal.openModal({
        title: data
          ? t('edit_autopost', 'Edit RSS feed')
          : t('add_autopost_title', 'Add RSS feed'),
        withCloseButton: true,
        children: <AddOrEditWebhook data={data} reload={mutate} />,
      });
    },
    []
  );
  const deleteHook = useCallback(
    (data: any) => async () => {
      if (
        await deleteDialog(
          t(
            'are_you_sure_you_want_to_delete',
            `Are you sure you want to delete ${data.title}?`,
            { name: data.title }
          )
        )
      ) {
        await fetch(`/autopost/${data.id}`, {
          method: 'DELETE',
        });
        mutate();
        toaster.show(t('rss_feed_deleted', 'RSS feed deleted'), 'success');
      }
    },
    []
  );
  const changeActive = useCallback(
    (data: any) => async (ac: 'on' | 'off') => {
      const response = await fetch(`/autopost/${data.id}/active`, {
        body: JSON.stringify({
          active: ac === 'on',
        }),
        method: 'POST',
      });
      if (!response.ok) {
        toaster.show('Could not update RSS feed', 'warning');
        return;
      }
      trackSetting('autopost', ac === 'on' ? 'enabled' : 'disabled');
      mutate();
    },
    [fetch, mutate, toaster]
  );
  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsHeader
        title={t('autopost', 'RSS to drafts')}
        description={t(
          'autopost_creates_drafts_from_your_rss_new_items',
          'Turn new articles from an RSS feed into drafts. Review and schedule them in the calendar.'
        )}
        action={
          <Button onClick={addWebhook()} className="font-[600]">
            {t('add_an_autopost', 'Add RSS feed')}
          </Button>
        }
      />
      {data?.length ? (
        <SettingsCard>
          {data.map((p: any) => (
            <SettingsRow
              key={p.id}
              label={p.title}
              description={<span className="block truncate">{p.url}</span>}
              stack
            >
              <div className="flex items-center gap-[12px]">
                <Switch
                  on={!!p.active}
                  label={t('active', 'Active')}
                  onChange={() => changeActive(p)(p.active ? 'off' : 'on')}
                />
                <RowButton onClick={addWebhook(p)}>{t('edit', 'Edit')}</RowButton>
                <RowButton onClick={deleteHook(p)}>
                  {t('delete', 'Delete')}
                </RowButton>
              </div>
            </SettingsRow>
          ))}
        </SettingsCard>
      ) : (
        <SettingsEmpty>
          {t('no_autoposts_yet', 'No RSS feeds yet')}
        </SettingsEmpty>
      )}
    </div>
  );
};
const details = object().shape({
  title: string().required(),
  content: string(),
  onSlot: boolean().required(),
  syncLast: boolean().required(),
  url: string().url().required(),
  active: boolean().required(),
  addPicture: boolean().required(),
  generateContent: boolean().required(),
  integrations: array().of(
    object().shape({
      id: string().required(),
    })
  ),
});
const getOptions = (t: (key: string, fallback: string) => string) => [
  {
    label: t('all_channels', 'All channels'),
    value: 'all',
  },
  {
    label: t('specific_channels', 'Specific channels'),
    value: 'specific',
  },
];
export const AddOrEditWebhook: FC<{
  data?: any;
  reload: () => void;
}> = (props) => {
  const { data, reload } = props;
  const fetch = useFetch();
  const t = useT();
  const options = getOptions(t);
  const [allIntegrations, setAllIntegrations] = useState(
    (JSON.parse(data?.integrations || '[]')?.length || 0) > 0
      ? options[1]
      : options[0]
  );
  const modal = useModals();
  const toast = useToaster();
  const [valid, setValid] = useState(data?.url || '');
  const [lastUrl, setLastUrl] = useState(data?.lastUrl || '');
  const form = useForm({
    resolver: yupResolver(details),
    values: {
      title: data?.title || '',
      content: data?.content || '',
      onSlot: data?.onSlot || false,
      syncLast: data?.syncLast || false,
      url: data?.url || '',
      // eslint-disable-next-line no-prototype-builtins
      active: data?.hasOwnProperty?.('active') ? data?.active : true,
      addPicture: data?.addPicture || false,
      // eslint-disable-next-line no-prototype-builtins
      generateContent: data?.hasOwnProperty?.('generateContent')
        ? data?.generateContent
        : true,
      integrations: JSON.parse(data?.integrations || '[]') || [],
    },
  });
  const generateContent = form.watch('generateContent');
  const content = form.watch('content');
  const url = form.watch('url');
  const syncLast = form.watch('syncLast');
  const addPicture = form.watch('addPicture');
  const integrations = form.watch('integrations');
  const integration = useCallback(async () => {
    return (await fetch('/integrations/list')).json();
  }, []);
  const changeIntegration = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const findValue = options.find(
        (option) => option.value === e.target.value
      )!;
      setAllIntegrations(findValue);
      if (findValue.value === 'all') {
        form.setValue('integrations', []);
      }
    },
    []
  );
  const { data: dataList, isLoading } = useSWR('integrations', integration, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });
  const toggle = (name: 'syncLast' | 'generateContent' | 'addPicture') =>
    form.setValue(name, !form.getValues(name), {
      shouldDirty: true,
      shouldValidate: true,
    });
  const callBack = useCallback(
    async (values: any) => {
      if (values.url !== valid || (!values.syncLast && !lastUrl) ||
        (allIntegrations.value === 'specific' && !values.integrations?.length)) return;
      const response = await fetch(data?.id ? `/autopost/${data?.id}` : '/autopost', {
        method: data?.id ? 'PUT' : 'POST',
        body: JSON.stringify({
          ...(data?.id
            ? {
                id: data.id,
              }
            : {}),
          ...values,
          ...(!syncLast
            ? {
                lastUrl,
              }
            : {
                lastUrl: '',
              }),
        }),
      });
      if (!response.ok) {
        toast.show('Could not save RSS feed', 'warning');
        return;
      }
      trackSetting('autopost', 'saved');
      toast.show(
        data?.id
          ? t('autopost_updated_successfully', 'RSS feed updated')
          : t('autopost_added_successfully', 'RSS feed added'),
        'success'
      );
      modal.closeAll();
      reload();
    },
    [data, valid, allIntegrations.value, lastUrl, syncLast, fetch, modal, reload, toast, t]
  );
  const sendTest = useCallback(async () => {
    const url = form.getValues('url');
    try {
      const { success, url: newUrl } = await (
        await fetch(`/autopost/send?url=${encodeURIComponent(url)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
        })
      ).json();
      if (!success || !newUrl) {
        setValid('');
        toast.show(t('could_not_use_rss_feed', 'Could not use this RSS feed'), 'warning');
        return;
      }
      toast.show(t('rss_valid', 'RSS valid!'), 'success');
      setValid(url);
      setLastUrl(newUrl);
    } catch {
      setValid('');
      toast.show(t('could_not_use_rss_feed', 'Could not use this RSS feed'), 'warning');
    }
  }, []);

  const specificWithoutChannels =
    allIntegrations.value === 'specific' && !integrations?.length;
  const tested = valid === url && (syncLast || !!lastUrl);

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(callBack)}>
        <div className="relative flex gap-[8px] flex-col flex-1">
          <Input
            label="Title"
            translationKey="label_title"
            {...form.register('title')}
          />
          <Input
            label="URL"
            translationKey="label_url"
            {...form.register('url')}
          />
          <SettingsCard>
            <SettingsRow
              label={t('autopost_include_latest', 'Include the latest item')}
              description={t(
                'autopost_include_latest_description',
                'Also create a draft from the newest item in the feed.'
              )}
            >
              <Switch
                on={!!syncLast}
                label={t('autopost_include_latest', 'Include the latest item')}
                onChange={() => toggle('syncLast')}
              />
            </SettingsRow>
            <SettingsRow
              label={t('autopost_write_with_ai', 'Write drafts with AI')}
              description={t(
                'autopost_write_with_ai_description',
                'Turn this off to use your own text for every draft.'
              )}
            >
              <Switch
                on={!!generateContent}
                label={t('autopost_write_with_ai', 'Write drafts with AI')}
                onChange={() => toggle('generateContent')}
              />
            </SettingsRow>
            <SettingsRow
              label={t('autopost_add_picture', 'Add a generated picture')}
              description={t(
                'autopost_add_picture_description',
                'Create an image with AI for every draft.'
              )}
            >
              <Switch
                on={!!addPicture}
                label={t('autopost_add_picture', 'Add a generated picture')}
                onChange={() => toggle('addPicture')}
              />
            </SettingsRow>
          </SettingsCard>
          {!generateContent && (
            <div className="flex flex-col gap-[6px] mt-[8px]">
              <div className="text-[14px]">
                {t('post_content', 'Post content')}
              </div>
              <CopilotTextarea
                disableBranding={true}
                className={fieldTextareaClassName}
                value={content}
                onChange={(e) => {
                  form.setValue('content', e.target.value);
                }}
                placeholder={t(
                  'write_your_post_placeholder',
                  'Write your post...'
                )}
                autosuggestionsConfig={{
                  textareaPurpose: `Assist me in writing social media post`,
                  chatApiConfigs: {},
                }}
              />
            </div>
          )}
          <div className="mt-[8px]">
            <Select
              value={allIntegrations.value}
              name="integrations"
              label="Integrations"
              translationKey="label_integrations"
              disableForm={true}
              onChange={changeIntegration}
            >
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
          {allIntegrations.value === 'specific' && dataList && !isLoading && (
            <PickPlatforms
              integrations={dataList.integrations}
              selectedIntegrations={integrations as any[]}
              onChange={(e) => form.setValue('integrations', e)}
              singleSelect={false}
              toolTip={true}
              isMain={true}
            />
          )}
          {!tested && (
            <p className="text-[13px] text-post0-muted">
              {t(
                'autopost_test_first',
                'Send a test to check the feed, then save.'
              )}
            </p>
          )}
          <ModalActions>
            <Button
              type="button"
              secondary={true}
              onClick={sendTest}
              disabled={!form.formState.isValid || specificWithoutChannels}
            >
              {t('send_test', 'Send test')}
            </Button>
            <Button
              type="submit"
              className="font-[600]"
              disabled={
                !tested || !form.formState.isValid || specificWithoutChannels
              }
            >
              {t('save', 'Save')}
            </Button>
          </ModalActions>
        </div>
      </form>
    </FormProvider>
  );
};
