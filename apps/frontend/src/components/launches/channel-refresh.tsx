'use client';

import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useSWRConfig } from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useToaster } from '@post0/react/toaster/toaster';
import type { Integrations } from './calendar.context';

type Channel = Pick<
  Integrations,
  'id' | 'refreshInformation' | 'refreshNeeded' | 'inBetweenSteps'
>;
export const canRefresh = (row: Channel) =>
  row.refreshInformation && !row.refreshNeeded && !row.inBetweenSteps;

export async function refreshInfo(
  fetch: ReturnType<typeof useFetch>,
  id: string
) {
  try {
    const response = await fetch(
      `/integrations/${encodeURIComponent(id)}/refresh-information`,
      { method: 'POST' }
    );
    return response.ok && (await response.json()).refreshed === true;
  } catch {
    return false;
  }
}

export function useRefreshChannels(rows: Channel[]) {
  const [busy, setBusy] = useState(false);
  const fetch = useFetch();
  const toast = useToaster();
  const { mutate } = useSWRConfig();
  const supported = rows.filter((row) => row.refreshInformation);
  const ready = supported.filter(canRefresh);
  async function refreshAll() {
    if (busy) return;
    setBusy(true);
    try {
      let count = 0;
      // Avoid bursts against provider APIs. A failed account doesn't block the rest.
      for (const row of ready) {
        if (await refreshInfo(fetch, row.id)) count++;
      }
      if (count) await mutate('/integrations/list');
      const skipped = supported.length - ready.length;
      const failed = ready.length - count;
      toast.show(
        [
          `${count} of ${supported.length} channels refreshed.`,
          skipped ? `${skipped} need attention in Channels.` : '',
          failed ? `${failed} failed. Try again.` : '',
        ]
          .filter(Boolean)
          .join(' '),
        skipped || failed ? 'warning' : 'success'
      );
    } catch {
      toast.show('Could not reload the channels. Try again.', 'warning');
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    supported: !!supported.length,
    disabled: busy || !ready.length,
    refreshAll,
  };
}

export function RefreshChannels({ rows }: { rows: Channel[] }) {
  const { supported, busy, disabled, refreshAll } = useRefreshChannels(rows);
  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={refreshAll}
      disabled={disabled}
      className="flex w-full items-center justify-center gap-2 rounded-[10px] border border-post0-line bg-white px-3 py-2 mb-2 text-[13px] font-semibold hover:bg-post0-hover disabled:opacity-60 mobile:min-h-[44px]"
    >
      <RefreshCw size={15} aria-hidden className={busy ? 'animate-spin' : ''} />
      <span role="status">{busy ? 'Refreshing…' : 'Refresh all channels'}</span>
    </button>
  );
}
