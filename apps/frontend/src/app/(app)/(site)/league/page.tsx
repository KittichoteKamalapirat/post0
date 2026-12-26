import { League } from '@post0/frontend/components/league/league';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';

export const metadata: Metadata = {
  title: brandedTitle('League'),
  description: '',
};

export default function Page() {
  if (process.env.POST0_LEAGUE_ENABLED !== 'true') {
    notFound();
  }
  return <League />;
}
