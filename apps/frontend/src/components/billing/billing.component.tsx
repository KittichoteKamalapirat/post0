'use client';

import { useCallback, useEffect } from 'react';
import useSWR from 'swr';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { MainBillingComponent } from './main.billing.component';
export const BillingComponent = () => {
  const user = useUser();
  if (user?.workspacePlan === 'apple') {
    return <section className="p-6">
      <h2 className="text-xl font-bold">Post0 Pro</h2>
      <p>This workspace has Pro. The person who subscribed can manage it in Apple subscriptions.</p>
    </section>;
  }
  if (user?.workspacePlan === 'unavailable') {
    return <p role="status">We couldn’t verify this workspace’s plan. Please try again later.</p>;
  }
  return <WebBilling key={user?.orgId} />;
};

const WebBilling = () => {
  const fetch = useFetch();
  const load = useCallback(async (path: string) => {
    return await (await fetch(path)).json();
  }, []);
  const { isLoading: isLoadingTier, data: tiers } = useSWR(
    '/user/subscription/tiers',
    load
  );
  const { isLoading: isLoadingSubscription, data: subscription } = useSWR(
    '/user/subscription',
    load
  );
  if (isLoadingSubscription || isLoadingTier) {
    return <LoadingComponent />;
  }
  return <MainBillingComponent sub={subscription?.subscription} />;
};
