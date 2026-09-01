import { MediaLayoutComponent } from '@gitroom/frontend/components/new-layout/layout.media.component';
import { Metadata } from 'next';
import { brandedTitle } from '@gitroom/helpers/configuration/brand.config';

export const metadata: Metadata = {
  title: brandedTitle('Media'),
  description: '',
};

export default async function Page() {
  return <MediaLayoutComponent />
}
