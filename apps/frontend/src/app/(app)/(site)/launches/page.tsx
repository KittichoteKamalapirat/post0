export const dynamic = 'force-dynamic';
import { LaunchesComponent } from '@post0/frontend/components/launches/launches.component';
import { Metadata } from 'next';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('Calendar'),
  description: '',
};
export default async function Index() {
  return <LaunchesComponent />;
}
