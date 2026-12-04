'use client';

import React, { FC, useCallback, useEffect, useState } from 'react';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { Integration } from '@prisma/client';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { Button } from '@post0/react/form/button';
import { useT } from '@post0/react/translation/get.transation.service.client';
export const CustomerModal: FC<{
  integration: Integration & {
    customer?: {
      id: string;
      name: string;
    };
  };
  onClose: () => void;
}> = (props) => {
  const t = useT();

  const fetch = useFetch();
  const { onClose, integration } = props;
  const [customer, setCustomer] = useState(
    integration.customer?.name || undefined
  );
  const modal = useModals();
  const loadCustomers = useCallback(async () => {
    return (await fetch('/integrations/customers')).json();
  }, []);
  const removeFromCustomer = useCallback(async () => {
    saveCustomer(true);
  }, []);
  const saveCustomer = useCallback(
    async (removeCustomer?: boolean) => {
      if (!customer) {
        return;
      }
      await fetch(`/integrations/${integration.id}/customer-name`, {
        method: 'PUT',
        body: JSON.stringify({
          name: removeCustomer ? '' : customer,
        }),
      });
      modal.closeAll();
      onClose();
    },
    [customer]
  );
  const { data } = useSWR('/customers', loadCustomers);
  return (
    <div className="relative w-full">
      <div className="flex flex-col gap-[6px]">
        <label
          htmlFor="customer-name"
          className="text-[14px] font-[500] text-post0-ink"
        >
          {t('select_customer_label', 'Group')}
        </label>
        <input
          id="customer-name"
          list="customer-name-options"
          value={customer ?? ''}
          onChange={(e) => setCustomer(e.target.value)}
          placeholder={t(
            'group_input_placeholder',
            'Pick a group or type a new name'
          )}
          autoComplete="off"
          className="bg-newBgColorInner h-[42px] border-newTableBorder border rounded-[8px] text-post0-ink placeholder:text-post0-placeholder px-[16px] text-[14px] outline-none focus-visible:border-post0-ink"
        />
        <datalist id="customer-name-options">
          {(data?.map((p: any) => p.name) || []).map((name: string) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </div>

      <div className="mt-[24px] flex items-center gap-[10px]">
        <Button onClick={() => saveCustomer()}>{t('save', 'Save')}</Button>
        {!!integration?.customer?.name && (
          <Button
            secondary
            className="!text-post0-accent"
            onClick={removeFromCustomer}
          >
            {t('remove_from_customer', 'Remove from group')}
          </Button>
        )}
      </div>
    </div>
  );
};
