'use client';

import useSWR from 'swr';
import { ContextWrapper } from '@post0/frontend/components/layout/user.context';
import { ReactNode, useCallback } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { Toaster } from '@post0/react/toaster/toaster';
import { MantineWrapper } from '@post0/react/helpers/mantine.wrapper';
import { useVariables } from '@post0/react/helpers/variable.context';
import { CopilotKit } from '@copilotkit/react-core';
import { ToolTip } from '@post0/frontend/components/layout/top.tip';
import { setUserTimezone } from '@post0/frontend/components/layout/set.timezone';
export const PreviewWrapper = ({ children }: { children: ReactNode }) => {
  const fetch = useFetch();
  const { backendUrl } = useVariables();
  const load = useCallback(async (path: string) => {
    return await (await fetch(path)).json();
  }, []);
  const { data: user } = useSWR('/user/self', load, {
    // dates are shown in the user's timezone, set before they are rendered
    onSuccess: (data) => setUserTimezone(data?.timezoneName),
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    refreshWhenOffline: false,
    refreshWhenHidden: false,
  });
  return (
    <ContextWrapper user={user}>
      <CopilotKit
        credentials="include"
        runtimeUrl={backendUrl + '/copilot/chat'}
        useSingleEndpoint={true}
        showDevConsole={false}
      >
        <MantineWrapper>
          <Toaster />
          <ToolTip />
          {children}
        </MantineWrapper>
      </CopilotKit>
    </ContextWrapper>
  );
};
