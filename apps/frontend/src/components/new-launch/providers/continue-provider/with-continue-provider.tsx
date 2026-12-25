'use client';

import { FC, useId, useCallback, useMemo, useState } from 'react';
import { useIntegration } from '@post0/frontend/components/launches/helpers/use.integration';
import useSWR from 'swr';
import clsx from 'clsx';
import { Button } from '@post0/react/form/button';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useCustomProviderFunction } from '@post0/frontend/components/launches/helpers/use.custom.provider.function';

const SWR_OPTIONS = {
  refreshWhenHidden: false,
  refreshWhenOffline: false,
  revalidateOnFocus: false,
  revalidateIfStale: false,
  revalidateOnMount: true,
  revalidateOnReconnect: false,
  refreshInterval: 0,
};

export interface ContinueProviderProps {
  onSave: (data: any) => Promise<void>;
  existingId: string[];
  initialData?: any[];
  isSaving?: boolean;
}

export interface EmptyStateMessage {
  key: string;
  text: string;
}

export interface ContinueProviderConfig<TItem, TSelection> {
  endpoint: string;
  swrKey: string;
  titleKey: string;
  titleDefault: string;
  emptyStateMessages?: EmptyStateMessage[];
  EmptyState?: FC<{
    alreadyConnected: boolean;
    retry?: () => void;
    checking: boolean;
    failed: boolean;
  }>;
  getSelectionValue: (item: TItem) => TSelection;
  transformSaveData: (selection: TSelection) => any;
  isSelected: (item: TItem, selection: TSelection | null) => boolean;
  details?: (item: TItem) => string;
  // A reason the item can't be picked; the row stays visible but disabled
  unavailableReason?: (item: TItem) => string | undefined;
  getItemId: (item: TItem) => string;
}

interface ChannelOption {
  name: string;
  picture?: string | { data?: { url?: string } };
  username?: string;
  subscriberCount?: string;
}

export function withContinueProvider<TItem extends ChannelOption, TSelection>(
  config: ContinueProviderConfig<TItem, TSelection>
): FC<ContinueProviderProps> {
  const {
    endpoint,
    swrKey,
    titleKey,
    titleDefault,
    emptyStateMessages = [],
    EmptyState,
    getSelectionValue,
    transformSaveData,
    isSelected,
    getItemId,
    unavailableReason,
  } = config;

  return function ContinueProviderComponent(props: ContinueProviderProps) {
    const { onSave, existingId, initialData, isSaving } = props;
    const { integration } = useIntegration();
    const call = useCustomProviderFunction();
    const t = useT();
    const group = useId();
    const [selection, setSelection] = useState<TSelection | null>(null);

    const { data, isLoading, isValidating, mutate, error } = useSWR(
      initialData ? null : [swrKey, integration?.id],
      async () => {
        const items = await call.get(endpoint);
        if (!Array.isArray(items)) throw new Error('Invalid channel list');
        return items as TItem[];
      },
      { ...SWR_OPTIONS, shouldRetryOnError: false }
    );

    const resolvedData = initialData || data;

    const handleSelect = useCallback(
      (item: TItem) => () => {
        setSelection(getSelectionValue(item));
      },
      []
    );

    const handleSave = useCallback(async () => {
      if (selection) {
        await onSave(transformSaveData(selection));
      }
    }, [onSave, selection]);

    const filteredData = useMemo(() => {
      return (
        (resolvedData as TItem[])?.filter(
          (item) => !existingId.includes(getItemId(item))
        ) || []
      );
    }, [resolvedData, existingId]);
    const hiddenCount =
      ((resolvedData as TItem[])?.length || 0) - filteredData.length;

    if (!filteredData.length && EmptyState) {
      return (
        <EmptyState
          alreadyConnected={!!resolvedData?.length}
          retry={initialData ? undefined : () => void mutate().catch(() => {})}
          checking={isValidating}
          failed={!!error}
        />
      );
    }

    if (!isLoading && !filteredData.length) {
      return (
        <div className="text-center text-base leading-6 text-textColor">
          {emptyStateMessages.map((msg, index) => (
            <span key={msg.key}>
              {t(msg.key, msg.text)}
              {index < emptyStateMessages.length - 1 && (
                <>
                  <br />
                  <br />
                </>
              )}
            </span>
          ))}
        </div>
      );
    }

    return (
      <div className="flex min-w-0 flex-col gap-5 text-textColor">
        <h1
          id={group}
          className="text-[22px] font-bold leading-tight tracking-tight"
        >
          {t(titleKey, titleDefault)}
        </h1>
        <div
          role="radiogroup"
          aria-labelledby={group}
          className="flex max-h-[52dvh] flex-col gap-2 overflow-y-auto p-1"
        >
          {filteredData.map((item) => {
            const details = config.details?.(item);
            const unavailable = unavailableReason?.(item);
            const selected = !unavailable && isSelected(item, selection);
            const picture =
              typeof item.picture === 'string'
                ? item.picture
                : item.picture?.data?.url;
            return (
              <label
                key={getItemId(item)}
                className={clsx(
                  'flex w-full shrink-0 items-center gap-3 rounded-2xl border p-3 focus-within:ring-2 focus-within:ring-textColor focus-within:ring-offset-2',
                  unavailable
                    ? 'cursor-not-allowed border-newBorder bg-newBgColorInner'
                    : selected
                    ? 'cursor-pointer border-textColor bg-input'
                    : 'cursor-pointer border-newBorder bg-newBgColorInner hover:bg-input'
                )}
              >
                <input
                  type="radio"
                  className="sr-only"
                  name={group}
                  value={getItemId(item)}
                  checked={selected}
                  disabled={isSaving || !!unavailable}
                  onChange={handleSelect(item)}
                />
                {picture ? (
                  <img
                    className={clsx(
                      'h-11 w-11 shrink-0 rounded-full object-cover',
                      unavailable && 'opacity-50'
                    )}
                    src={picture}
                    alt=""
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-newBorder font-semibold"
                  >
                    {item.name.slice(0, 1)}
                  </span>
                )}
                <span className="min-w-0 flex-1 text-start [overflow-wrap:anywhere]">
                  <span className="block text-base font-semibold">
                    {item.name}
                  </span>
                  {item.username && (
                    <span className="block text-sm text-[var(--post0-muted)]">
                      {item.username}
                    </span>
                  )}
                  {details && (
                    <span className="block text-sm text-[var(--post0-muted)]">
                      {details}
                    </span>
                  )}
                  {unavailable && (
                    <span className="mt-1 block text-sm text-[var(--post0-muted)]">
                      {unavailable}
                    </span>
                  )}
                  {item.subscriberCount && (
                    <span className="block text-sm text-[var(--post0-muted)]">
                      {Number(item.subscriberCount).toLocaleString()}{' '}
                      {t('subscribers', 'subscribers')}
                    </span>
                  )}
                </span>
                <span
                  aria-hidden="true"
                  className={clsx(
                    'grid h-5 w-5 shrink-0 place-items-center rounded-full border',
                    unavailable && 'hidden',
                    selected
                      ? 'border-textColor bg-textColor'
                      : 'border-newBorder'
                  )}
                >
                  {selected && (
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                      <path
                        d="m3 8 3 3 7-7"
                        stroke="white"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </span>
              </label>
            );
          })}
        </div>
        {hiddenCount > 0 && (
          <p className="text-sm text-[var(--post0-muted)]">
            {t(
              'already_connected_hidden',
              'Already connected in this workspace, so not shown: {{count}}',
              { count: hiddenCount }
            )}
          </p>
        )}
        <Button
          className="min-h-12 w-full focus-visible:ring-2 focus-visible:ring-textColor focus-visible:ring-offset-2"
          disabled={!selection || isSaving}
          loading={isSaving}
          onClick={handleSave}
        >
          {t('save', 'Save')}
        </Button>
      </div>
    );
  };
}
