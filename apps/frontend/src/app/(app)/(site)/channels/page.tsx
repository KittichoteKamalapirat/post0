export const dynamic = 'force-dynamic';
import { ChannelsComponent } from '@post0/frontend/components/channels/channels.component';
import { Metadata } from 'next';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('Channels'),
  description: '',
};
export default async function Index() {
  return <ChannelsComponent />;
}
