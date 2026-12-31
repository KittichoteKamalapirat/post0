import { redirect } from 'next/navigation';
import { internalFetch } from '@post0/helpers/utils/internal.fetch';
import { assertLaunchpad } from '@post0/frontend/components/launchpad/launchpad.chrome';
import { getSiteAccount } from '@post0/frontend/components/post0-site/site-account';
import { launchpadUrl } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

// The one page of the launch site that is on the address of the app, where the
// session is. It sends a signed-in visitor back with a pass to sign in there
export default async function LaunchpadSignInPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string | string[] }>;
}) {
  assertLaunchpad();
  const { state } = await searchParams;
  if (typeof state !== 'string' || !state) {
    redirect(launchpadUrl());
  }
  if (!(await getSiteAccount())) {
    redirect(
      `/auth?returnUrl=${encodeURIComponent(
        `${process.env.FRONTEND_URL}/launchpad/signin?state=${encodeURIComponent(
          state
        )}`
      )}`
    );
  }
  const response = await internalFetch('/launchpad/pass', {
    method: 'POST',
    body: JSON.stringify({ state }),
  });
  if (!response.ok) {
    throw new Error(`Signing in to the launch site failed: ${response.status}`);
  }
  const { pass } = await response.json();
  redirect(
    `${launchpadUrl()}/api/auth/launchpad/finish?pass=${encodeURIComponent(
      pass
    )}`
  );
}
