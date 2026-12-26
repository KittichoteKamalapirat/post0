import { Seo } from '@post0/frontend/components/seo/seo';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';

export const metadata: Metadata = {
  title: brandedTitle('AI search'),
  description: '',
};

export default function Page() {
  if (process.env.POST0_SEO_ENABLED !== 'true') {
    notFound();
  }
  return <Seo />;
}
