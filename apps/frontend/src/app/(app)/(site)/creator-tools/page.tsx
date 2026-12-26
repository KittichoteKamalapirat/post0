import { Tools } from '@post0/frontend/components/tools/tools';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';

export const metadata: Metadata = {
  title: brandedTitle('Tools'),
  description: '',
};

export default function Page() {
  if (process.env.POST0_TOOLS_ENABLED !== 'true') {
    notFound();
  }
  return <Tools />;
}
