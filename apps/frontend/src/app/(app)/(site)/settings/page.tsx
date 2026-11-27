import { SettingsPopup } from '@post0/frontend/components/layout/settings.component';
export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('Settings'),
  description: '',
};
export default async function Index(props: {
  searchParams: Promise<{
    code: string;
  }>;
}) {
  const searchParams = await props.searchParams;
  return <SettingsPopup />;
}
