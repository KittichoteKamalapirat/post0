export const dynamic = 'force-dynamic';
import { LaunchesComponent } from '@gitroom/frontend/components/launches/launches.component';
import { Metadata } from 'next';
import { brandedTitle } from '@gitroom/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('Calendar'),
  description: '',
};
export default async function Index() {
  return <LaunchesComponent />;
}
