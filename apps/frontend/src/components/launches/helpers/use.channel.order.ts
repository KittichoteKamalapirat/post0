'use client';

import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { useRef } from 'react';
import useSWR from 'swr';

type ChannelOrder = {
  userId: string;
  organizationId: string;
  ids: string[];
};

export function useChannelOrder() {
  const fetch = useFetch();
  const user = useUser();
  const userId = user?.id;
  const organizationId = user?.orgId;
  const path = '/integrations/channel-order';
  const tail = useRef(Promise.resolve());

  const request = async (ids?: string[]) => {
    const response = await fetch(path, ids ? {
      method: 'PUT',
      body: JSON.stringify({ userId, organizationId, ids }),
    } : { cache: 'no-store' });
    if (!response.ok) throw new Error('Channel order unavailable');
    const order: ChannelOrder = await response.json();
    if (order.userId !== userId || order.organizationId !== organizationId ||
        !Array.isArray(order.ids)) {
      throw new Error('Workspace changed');
    }
    return order.ids;
  };

  const { data, mutate } = useSWR(
    userId && organizationId ? [path, userId, organizationId] : null,
    () => request()
  );

  const save = (ids: string[]) => {
    // Serialize moves across groups so rapid keyboard moves cannot arrive in reverse order.
    const result = tail.current.then(async () => {
      const saved = await request(ids);
      await mutate(saved, { revalidate: false });
    });
    tail.current = result.catch(() => undefined);
    return result;
  };

  return { ids: data, save };
}
