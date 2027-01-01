import { cache } from 'react';
import { internalFetch } from '@post0/helpers/utils/internal.fetch';
import { getSiteAccount } from '@post0/frontend/components/post0-site/site-account';

// What everybody can read. Null when it is not there; a server that does not
// answer is an error, and not an empty page
export const loadLaunchpad = cache(async <T>(path: string) => {
  const response = await internalFetch(`/public/launchpad${path}`, {
    cache: 'no-store',
  });
  if (response.ok) {
    return (await response.json()) as T;
  }
  if (response.status < 500) {
    return null;
  }
  throw new Error(`Loading the launch site failed: ${response.status}`);
});

// The products of this week the visitor voted for
export const loadLaunchpadVotes = async () => {
  const signedIn = !!(await getSiteAccount());
  if (!signedIn) {
    return { signedIn, voted: [] as string[] };
  }
  const votes = await internalFetch('/launchpad/votes', { cache: 'no-store' })
    .then((response) => (response.ok ? response.json() : null))
    .catch((): null => null);
  return { signedIn, voted: (votes?.products ?? []) as string[] };
};
