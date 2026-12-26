'use client';

import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useSWRConfig } from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useToaster } from '@post0/react/toaster/toaster';
import type { Integrations } from './calendar.context';
import { pillOutlineClassName } from '@post0/frontend/components/design/primitives';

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

export function RefreshChannels({ rows }: { rows: Channel[] }) {
  const [busy, setBusy] = useState(false);
  const fetch = useFetch();
  const toast = useToaster();
  const { mutate } = useSWRConfig();
  const supported = rows.filter((row) => row.refreshInformation);
  const ready = supported.filter(canRefresh);
  if (!supported.length) return null;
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
  return (
    <button
      type="button"
      onClick={refreshAll}
      disabled={busy || !ready.length}
      aria-label="Refresh all channels"
      className={`self-start inline-flex h-[34px] gap-[7px] ps-[12px] pe-[14px] text-[13.5px] whitespace-nowrap mobile:h-[44px] ${pillOutlineClassName}`}
    >
      <RefreshCw size={14} aria-hidden className={busy ? 'animate-spin' : ''} />
      <span role="status">{busy ? 'Refreshing…' : 'Refresh all'}</span>
    </button>
  );
}
