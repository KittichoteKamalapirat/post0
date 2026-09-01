import { ThirdPartyComponent } from '@gitroom/frontend/components/third-parties/third-party.component';

export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { brandedTitle } from '@gitroom/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('Integrations'),
  description: '',
};
export default async function Index() {
  return <ThirdPartyComponent />;
}
