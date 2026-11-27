import { MediaLayoutComponent } from '@post0/frontend/components/new-layout/layout.media.component';
import { Metadata } from 'next';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';

export const metadata: Metadata = {
  title: brandedTitle('Media'),
  description: '',
};

export default async function Page() {
  return <MediaLayoutComponent />
}
