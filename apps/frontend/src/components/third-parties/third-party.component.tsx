'use client';

import ImageWithFallback from '@post0/react/helpers/image.with.fallback';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { ThirdPartyListComponent } from '@post0/frontend/components/third-parties/third-party.list.component';
import React, { FC, useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useToaster } from '@post0/react/toaster/toaster';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import {
  RowButton,
  SectionLabel,
  SettingsCard,
  SettingsHeader,
} from '@post0/frontend/components/design/primitives';

// Removes a connected integration, after asking.
export const ThirdPartyRemoveButton: FC<{
  reload: () => void;
  tParty: { id: string };
}> = (props) => {
  const { tParty, reload } = props;
  const fetch = useFetch();
  const t = useT();
  const toaster = useToaster();

  const deleteChannel = async () => {
    if (
      !(await deleteDialog('Are you sure you want to delete this integration?'))
    ) {
      return;
    }

    const res = await fetch(`/third-party/${tParty.id}`, {
      method: 'DELETE',
    });

    if (res.ok) {
      toaster.show('Integration deleted successfully', 'success');
      reload();
    } else {
      const error = await res.json();
      console.error('Error deleting integration:', error);
    }
  };

  return (
    <RowButton onClick={deleteChannel}>
      {t('remove', 'Remove')}
    </RowButton>
  );
};

export const ThirdPartyComponent = () => {
  const t = useT();
  const fetch = useFetch();

  const integrations = useCallback(async () => {
    return (await fetch('/third-party')).json();
  }, []);

  const { data, isLoading, mutate } = useSWR('third-party', integrations, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    revalidateOnMount: true,
    refreshWhenHidden: false,
    refreshWhenOffline: false,
  });
  return (
    <div className="flex flex-col gap-[24px]">
      <SettingsHeader
        title={t('integrations', 'Integrations')}
        description={t(
          'integrations_description',
          'Connect other tools to create or import media for your posts.'
        )}
      />
      {!isLoading && !!data?.length && (
        <section className="flex flex-col gap-[10px]">
          <SectionLabel className="px-[4px]">
            {t('connected_integrations', 'Connected')}
          </SectionLabel>
          <SettingsCard>
            {data.map((p: any) => (
              <div
                key={p.id}
                className="px-[18px] py-[12px] flex items-center justify-between gap-[12px]"
              >
                <div className="flex items-center gap-[12px] min-w-0">
                  <ImageWithFallback
                    fallbackSrc={`/icons/third-party/${p.identifier}.png`}
                    src={`/icons/third-party/${p.identifier}.png`}
                    className="rounded-full"
                    alt={p.title}
                    width={32}
                    height={32}
                  />
                  <div
                    className="text-[14px] font-[500] text-post0-ink whitespace-nowrap text-ellipsis overflow-hidden"
                    data-tooltip-id="tooltip"
                    data-tooltip-content={p.title}
                  >
                    {p.name}
                  </div>
                </div>
                <ThirdPartyRemoveButton reload={mutate} tParty={p} />
              </div>
            ))}
          </SettingsCard>
        </section>
      )}
      <ThirdPartyListComponent reload={mutate} />
    </div>
  );
};
