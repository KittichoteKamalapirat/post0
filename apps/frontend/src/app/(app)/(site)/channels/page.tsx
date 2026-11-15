export const dynamic = 'force-dynamic';
import { ChannelsComponent } from '@gitroom/frontend/components/channels/channels.component';
import { Metadata } from 'next';
import { brandedTitle } from '@gitroom/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('Channels'),
  description: '',
};
export default async function Index() {
  return <ChannelsComponent />;
}
