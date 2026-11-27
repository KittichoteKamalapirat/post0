export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { PlatformAnalytics } from '@post0/frontend/components/platform-analytics/platform.analytics';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('Analytics'),
  description: '',
};
export default async function Index() {
  return <PlatformAnalytics />;
}
