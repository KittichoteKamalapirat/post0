export const dynamic = 'force-dynamic';
import { LaunchesComponent } from '@post0/frontend/components/launches/launches.component';
import { Metadata } from 'next';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';
export const metadata: Metadata = {
  // the same name the sidebar uses (see useCalendarLabel)
  title: brandedTitle(process.env.IS_GENERAL ? 'Calendar' : 'Launches'),
  description: '',
};
export default async function Index() {
  return <LaunchesComponent />;
}
