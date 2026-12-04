'use client';

import { useFetch } from '@post0/helpers/utils/custom.fetch';
import useSWR from 'swr';
import React, { FC, useCallback, useState } from 'react';
import { Button } from '@post0/react/form/button';
import { useRouter } from 'next/navigation';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { FieldValues, FormProvider, useForm } from 'react-hook-form';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Input } from '@post0/react/form/input';
import { useToaster } from '@post0/react/toaster/toaster';
import {
  ModalActions,
  RowButton,
  SectionLabel,
} from '@post0/frontend/components/design/primitives';

export const ApiModal: FC<{
  identifier: string;
  title: string;
  update: () => void;
}> = (props) => {
  const { title, identifier, update } = props;
  const fetch = useFetch();
  const router = useRouter();
  const modal = useModals();
  const toaster = useToaster();
  const [loading, setLoading] = useState(false);
  const closePopup = useCallback(() => {
    modal.closeAll();
  }, []);

  const methods = useForm({
    mode: 'onChange',
  });

  const close = useCallback(() => {
    if (closePopup) {
      return closePopup();
    }
    modal.closeAll();
  }, []);

  const submit = useCallback(
    async (data: FieldValues) => {
      setLoading(true);
      const add = await fetch(`/third-party/${identifier}`, {
        method: 'POST',
        body: JSON.stringify({
          api: data.api,
        }),
      });

      if (add.ok) {
        toaster.show('Integration added successfully', 'success');
        if (closePopup) {
          closePopup();
        } else {
          modal.closeAll();
        }
        router.refresh();
        if (update) update();
        return;
      }

      const { message } = await add.json();

      methods.setError('api', {
        message,
      });

      setLoading(false);
    },
    [props]
  );

  const t = useT();

  return (
    <div className="relative">
      <FormProvider {...methods}>
        <form className="flex flex-col" onSubmit={methods.handleSubmit(submit)}>
          <Input label="API key" translationKey="label_api_key" name="api" />
          <ModalActions>
            <Button type="button" secondary onClick={close}>
              {t('cancel', 'Cancel')}
            </Button>
            <Button loading={loading} type="submit" className="font-[600]">
              {t('add_integration', 'Add integration')}
            </Button>
          </ModalActions>
        </form>
      </FormProvider>
    </div>
  );
};

export const ThirdPartyListComponent: FC<{ reload: () => void }> = (props) => {
  const fetch = useFetch();
  const modals = useModals();
  const t = useT();
  const { reload } = props;

  const integrationsList = useCallback(async () => {
    return (await fetch('/third-party/list')).json();
  }, []);

  const { data } = useSWR('third-party-list', integrationsList, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });

  const addApiKey = useCallback(
    (title: string, identifier: string) => () => {
      modals.openModal({
        title: `Add API key for ${title}`,
        children: (
          <ApiModal identifier={identifier} title={title} update={reload} />
        ),
      });
    },
    []
  );

  // Installed on the other platform, not connected here with an API key.
  // noopener: the page it ends on closes itself when it has an opener
  const install = useCallback(
    (installUrl: string) => () => {
      window.open(installUrl, '_blank', 'noopener,noreferrer');
    },
    []
  );

  return (
    <section className="flex flex-col gap-[10px]">
      <SectionLabel className="px-[4px]">
        {t('available_integrations', 'Available')}
      </SectionLabel>
      <div className="grid grid-cols-2 mobile:!grid-cols-1 gap-[12px]">
        {data?.map((p: any) => (
          <div
            onClick={
              p.installUrl
                ? install(p.installUrl)
                : addApiKey(p.title, p.identifier)
            }
            key={p.identifier}
            className="p-[16px] bg-white border border-post0-line rounded-[12px] transition-colors hover:bg-post0-hover text-post0-ink flex flex-col gap-[8px] cursor-pointer"
          >
            <img
              className="w-[32px] h-[32px] rounded-[8px]"
              src={`/icons/third-party/${p.identifier}.png`}
              alt=""
            />
            <div className="text-[15px] font-[600]">{p.title}</div>
            <div className="text-[14px] leading-[1.45] text-post0-muted">
              {p.description}
            </div>
            <RowButton className="mt-auto self-start">
              {t('add', 'Add')}
            </RowButton>
          </div>
        ))}
      </div>
    </section>
  );
};
