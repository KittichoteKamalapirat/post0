'use client';

import { trackSetting } from '../settings/settings-events';
import {
  PlugSettings,
  PlugsInterface,
  usePlugs,
} from '@post0/frontend/components/plugs/plugs.context';
import { Button } from '@post0/react/form/button';
import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import useSWR, { mutate } from 'swr';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import {
  FormProvider,
  SubmitHandler,
  useForm,
  useFormContext,
} from 'react-hook-form';
import { Input } from '@post0/react/form/input';
import { CopilotTextarea } from '@copilotkit/react-textarea';
import { string, object } from 'yup';
import { yupResolver } from '@hookform/resolvers/yup';
import { useToaster } from '@post0/react/toaster/toaster';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  fieldTextareaClassName,
  ModalActions,
  RowButton,
  Switch,
} from '@post0/frontend/components/design/primitives';
export function convertBackRegex(s: string) {
  const matches = s.match(/\/(.*)\/([a-z]*)/);
  const pattern = matches?.[1] || '';
  const flags = matches?.[2] || '';
  return new RegExp(pattern, flags);
}
export const TextArea: FC<{
  name: string;
  label?: string;
  placeHolder: string;
}> = (props) => {
  const form = useFormContext();
  const { onChange, onBlur, ...all } = form.register(props.name);
  const value = form.watch(props.name);
  return (
    <div className="flex flex-col gap-[6px]">
      {!!props.label && <div className="text-[14px]">{props.label}</div>}
      <textarea className="hidden" {...all}></textarea>
      <CopilotTextarea
        disableBranding={true}
        placeholder={props.placeHolder}
        value={value}
        className={fieldTextareaClassName}
        onChange={(e) => {
          onChange({
            target: {
              name: props.name,
              value: e.target.value,
            },
          });
        }}
        autosuggestionsConfig={{
          textareaPurpose: `Assist me in writing social media posts.`,
          chatApiConfigs: {},
        }}
      />
      <div className="text-red-400 text-[12px]">
        {(form?.formState?.errors?.[props.name]?.message as string) || (
          <>&nbsp;</>
        )}
      </div>
    </div>
  );
};
export const PlugPop: FC<{
  plug: PlugsInterface;
  settings: PlugSettings;
  data?: {
    activated: boolean;
    data: string;
    id: string;
    integrationId: string;
    organizationId: string;
    plugFunction: string;
  };
}> = (props) => {
  const { plug, settings, data } = props;
  const { closeAll } = useModals();
  const fetch = useFetch();
  const toaster = useToaster();
  const values = useMemo(() => {
    if (!data?.data) {
      return {};
    }
    return JSON.parse(data.data).reduce((acc: any, current: any) => {
      return {
        ...acc,
        [current.name]: current.value,
      };
    }, {} as any);
  }, []);
  const yupSchema = useMemo(() => {
    return object(
      plug.fields.reduce((acc, field) => {
        return {
          ...acc,
          [field.name]: field.validation
            ? string().required().matches(convertBackRegex(field.validation), {
                message: 'Invalid value',
              })
            : null,
        };
      }, {})
    );
  }, []);
  const form = useForm({
    resolver: yupResolver(yupSchema),
    values,
    mode: 'all',
  });
  const submit: SubmitHandler<any> = useCallback(async (data) => {
    const response = await fetch(`/integrations/${settings.providerId}/plugs`, {
      method: 'POST',
      body: JSON.stringify({
        func: plug.methodName,
        fields: Object.keys(data).map((key) => ({
          name: key,
          value: data[key],
        })),
      }),
    });
    if (!response.ok) {
      toaster.show('Could not save automation', 'warning');
      return;
    }
    trackSetting('plugs', 'saved');
    toaster.show('Automation saved', 'success');
    closeAll();
  }, []);

  const t = useT();

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(submit)}>
        <div className="relative mx-auto flex flex-col gap-[8px]">
          <div className="text-[14px] leading-[1.45] text-post0-muted mb-[8px]">
            {plug.description}
          </div>
          {plug.fields.map((field) => (
            <div key={field.name}>
              {field.type === 'richtext' ? (
                <TextArea
                  name={field.name}
                  label={field.description}
                  placeHolder={field.placeholder}
                />
              ) : (
                <Input
                  name={field.name}
                  label={field.description}
                  placeholder={field.placeholder}
                  type={field.type}
                />
              )}
            </div>
          ))}
          <ModalActions>
            <Button type="button" secondary onClick={closeAll}>
              {t('cancel', 'Cancel')}
            </Button>
            <Button type="submit" className="font-[600]">
              {data ? t('save', 'Save') : t('activate', 'Activate')}
            </Button>
          </ModalActions>
        </div>
      </form>
    </FormProvider>
  );
};
export const PlugItem: FC<{
  plug: PlugsInterface;
  addPlug: (data: any) => void;
  data?: {
    activated: boolean;
    data: string;
    id: string;
    integrationId: string;
    organizationId: string;
    plugFunction: string;
  };
}> = (props) => {
  const { plug, addPlug, data } = props;
  const [activated, setActivated] = useState(!!data?.activated);
  useEffect(() => {
    setActivated(!!data?.activated);
  }, [data?.activated]);
  const fetch = useFetch();
  const toaster = useToaster();
  const changeActivated = useCallback(
    async (status: 'on' | 'off') => {
      const response = await fetch(`/integrations/plugs/${data?.id}/activate`, {
        body: JSON.stringify({
          status: status === 'on',
        }),
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        toaster.show('Could not update automation', 'warning');
        return;
      }
      trackSetting('plugs', status === 'on' ? 'enabled' : 'disabled');
      setActivated(status === 'on');
    },
    [data?.id, fetch, toaster]
  );
  const t = useT();
  return (
    <div
      onClick={() => addPlug(data)}
      key={plug.title}
      className="cursor-pointer rounded-[12px] bg-white border border-post0-line p-[16px] flex flex-col gap-[8px] transition-colors hover:bg-post0-hover"
    >
      <div className="flex items-center gap-[12px]">
        <div className="flex-1 text-[15px] font-[600] text-post0-ink">
          {plug.title}
        </div>
        {!!data && (
          <div onClick={(e) => e.stopPropagation()}>
            <Switch
              on={activated}
              label={plug.title}
              onChange={() => changeActivated(activated ? 'off' : 'on')}
            />
          </div>
        )}
      </div>
      <div className="text-[14px] leading-[1.45] text-post0-muted">
        {plug.description}
      </div>
      <RowButton className="self-start mt-[8px]">
        {!data ? t('set_up_plug', 'Set up') : t('edit_plug', 'Edit')}
      </RowButton>
    </div>
  );
};
export const Plug = () => {
  const plug = usePlugs();
  const modals = useModals();
  const fetch = useFetch();
  const load = useCallback(async () => {
    return (await fetch(`/integrations/${plug.providerId}/plugs`)).json();
  }, [plug.providerId]);
  const { data, isLoading, mutate } = useSWR(`plugs-${plug.providerId}`, load);
  const addEditPlug = useCallback(
    (p: PlugsInterface) =>
      (data?: {
        activated: boolean;
        data: string;
        id: string;
        integrationId: string;
        organizationId: string;
        plugFunction: string;
      }) => {
        modals.openModal({
          onClose() {
            mutate();
          },
          size: '500px',
          title: p.title,
          children: (
            <PlugPop
              plug={p}
              data={data}
              settings={{
                identifier: plug.identifier,
                providerId: plug.providerId,
                name: plug.name,
              }}
            />
          ),
        });
      },
    [data]
  );
  if (isLoading) {
    return null;
  }
  return (
    <div className="grid grid-cols-2 mobile:!grid-cols-1 gap-[16px] items-start">
      {plug.plugs.map((p) => (
        <PlugItem
          key={p.title + '-' + plug.providerId}
          addPlug={addEditPlug(p)}
          plug={p}
          data={data?.find((a: any) => a.plugFunction === p.methodName)}
        />
      ))}
    </div>
  );
};
