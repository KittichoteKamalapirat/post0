import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  assertLaunchpad,
  launchpadMetadata,
} from '@post0/frontend/components/launchpad/launchpad.chrome';
import { LaunchpadPage } from '@post0/frontend/components/launchpad/launchpad.page';
import { LaunchpadWeekList } from '@post0/frontend/components/launchpad/launchpad.week';
import {
  loadLaunchpad,
  loadLaunchpadVotes,
} from '@post0/frontend/components/launchpad/launchpad.load';
import type { LaunchpadWeek } from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

export const metadata: Metadata = launchpadMetadata(
  'New products every Monday',
  'See the products that launch this week and upvote the ones you like. Free, with no ads.'
);

export default async function LaunchpadWeekPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string | string[] }>;
}) {
  assertLaunchpad();
  const { week } = await searchParams;
  const [shown, { signedIn, voted }] = await Promise.all([
    loadLaunchpad<LaunchpadWeek>(
      typeof week === 'string' ? `?week=${encodeURIComponent(week)}` : ''
    ),
    loadLaunchpadVotes(),
  ]);
  if (!shown) {
    notFound();
  }
  return (
    <LaunchpadPage>
      <LaunchpadWeekList
        // another week starts with its own votes
        key={shown.week}
        shown={shown}
        voted={voted}
        signedIn={signedIn}
      />
    </LaunchpadPage>
  );
}
