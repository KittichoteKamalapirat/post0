'use client';

import { FC } from 'react';
import { useSearchParams } from 'next/navigation';
import { useVariables } from '@post0/react/helpers/variable.context';
import { useUser } from '@post0/frontend/components/layout/user.context';
import { InspirationBoard } from '@post0/frontend/components/inspiration/inspiration.board';
import { ListeningView } from '@post0/frontend/components/listening/listening.view';

// The saved videos, or listening at ?view=listening when it is turned on; the
// menu links to both. A guest workspace cannot use listening, so it sees the
// saved videos only.
export const InspirationViews: FC = () => {
  const user = useUser();
  const { listeningEnabled } = useVariables();
  const listening = useSearchParams().get('view') === 'listening';

  return listening && listeningEnabled && !user?.post0Guest ? (
    <ListeningView />
  ) : (
    <InspirationBoard />
  );
};
