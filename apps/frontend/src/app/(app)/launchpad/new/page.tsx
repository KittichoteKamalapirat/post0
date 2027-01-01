import type { Metadata } from 'next';
import {
  assertLaunchpad,
  launchpadMetadata,
} from '@post0/frontend/components/launchpad/launchpad.chrome';
import { LaunchpadPage } from '@post0/frontend/components/launchpad/launchpad.page';
import { LaunchpadNew } from '@post0/frontend/components/launchpad/launchpad.new';
import { launchpadMcpUrl } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import { getSiteAccount } from '@post0/frontend/components/post0-site/site-account';

export const metadata: Metadata = launchpadMetadata(
  'Launch your product',
  'Paste a link and we fill in the form for you. Launching is free.'
);

export default async function LaunchpadNewPage() {
  assertLaunchpad();
  return (
    <LaunchpadPage>
      <LaunchpadNew
        signedIn={!!(await getSiteAccount())}
        mcpUrl={launchpadMcpUrl()}
      />
    </LaunchpadPage>
  );
}
