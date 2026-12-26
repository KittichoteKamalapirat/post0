'use client';

import { FC } from 'react';
import { useSearchParams } from 'next/navigation';
import { useVariables } from '@post0/react/helpers/variable.context';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { Segmented } from '@post0/frontend/components/design/segmented';
import { InspirationBoard } from '@post0/frontend/components/inspiration/inspiration.board';
import { ListeningView } from '@post0/frontend/components/listening/listening.view';

// Keeps the view in the address as ?view=listening, without loading the page
// again, as the Settings tabs do
const select = (view: string) => {
  const next = new URL(window.location.href);
  if (view === 'listening') {
    next.searchParams.set('view', view);
  } else {
    next.searchParams.delete('view');
  }
  window.history.pushState(null, '', next);
};

// The saved videos, and listening beside them when it is turned on. A guest
// workspace cannot use listening, so it sees the saved videos only.
export const InspirationViews: FC = () => {
  const t = useT();
  const user = useUser();
  const { listeningEnabled } = useVariables();
  const view =
    useSearchParams().get('view') === 'listening' ? 'listening' : 'saved';

  if (!listeningEnabled || user?.post0Guest) {
    return <InspirationBoard />;
  }

  return (
    <div className="flex-1 min-w-0 flex flex-col gap-[20px]">
      <div className="flex">
        <Segmented
          value={view}
          options={[
            { value: 'saved', label: t('listening_saved', 'Saved') },
            { value: 'listening', label: t('listening_tab', 'Listening') },
          ]}
          onChange={(picked) => {
            if (picked !== view) {
              select(picked);
            }
          }}
        />
      </div>
      {view === 'listening' ? <ListeningView /> : <InspirationBoard />}
    </div>
  );
};
