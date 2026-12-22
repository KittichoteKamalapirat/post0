import { useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useUser } from '../layout/user.context';

export const usePost0Usage = (enabled = true) => {
  const user = useUser();
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch('/post0/video-batches/usage');
    if (!response.ok) throw new Error('Usage unavailable.');
    const usage: { orgId: string; used: number; limit: number; resetsAt: string } = await response.json();
    if (usage.orgId !== user?.orgId) throw new Error('Workspace changed.');
    return usage;
  }, [fetch, user?.orgId]);
  return useSWR(enabled && user?.orgId ? ['post0-usage', user.orgId] : null, load);
};

export type Post0Referral = {
  orgId: string;
  code: string | null;
  perFriend: number;
  max: number;
  joined: number;
  posted: number;
  bonus: number;
};

export const usePost0Referral = (enabled = true) => {
  const user = useUser();
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch('/post0/video-batches/referral');
    if (!response.ok) throw new Error('Referral unavailable.');
    const referral: Post0Referral = await response.json();
    if (referral.orgId !== user?.orgId) throw new Error('Workspace changed.');
    return referral;
  }, [fetch, user?.orgId]);
  return useSWR(enabled && user?.orgId ? ['post0-referral', user.orgId] : null, load);
};
