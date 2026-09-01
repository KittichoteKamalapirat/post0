import { LifetimeDeal } from '@gitroom/frontend/components/billing/lifetime.deal';
export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { brandedTitle } from '@gitroom/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('Lifetime deal'),
  description: '',
};
export default async function Page() {
  return <LifetimeDeal />;
}
