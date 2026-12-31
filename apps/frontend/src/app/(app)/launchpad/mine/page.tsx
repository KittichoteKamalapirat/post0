import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import {
  assertLaunchpad,
  launchpadMetadata,
  LaunchpadPage,
} from '@post0/frontend/components/launchpad/launchpad.chrome';
import { LaunchpadMineList } from '@post0/frontend/components/launchpad/launchpad.mine';
import { getSiteAccount } from '@post0/frontend/components/post0-site/site-account';

export const metadata: Metadata = launchpadMetadata(
  'Your launches',
  'The products you launched, and posts to share them.'
);

export default async function LaunchpadMinePage() {
  assertLaunchpad();
  const account = await getSiteAccount();
  if (!account) {
    redirect(
      `/auth?returnUrl=${encodeURIComponent(
        `${process.env.FRONTEND_URL}/launchpad/mine`
      )}`
    );
  }
  return (
    <LaunchpadPage>
      <LaunchpadMineList admin={account.admin} />
    </LaunchpadPage>
  );
}
