import { CreateVideo } from '@post0/frontend/components/create/create.video';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';

export const metadata: Metadata = {
  title: brandedTitle('Create'),
  description: '',
};

export default function Page() {
  if (process.env.POST0_CREATE_ENABLED !== 'true') {
    notFound();
  }
  return <CreateVideo />;
}
