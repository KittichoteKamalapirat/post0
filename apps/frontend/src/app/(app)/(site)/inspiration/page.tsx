import { InspirationBoard } from '@post0/frontend/components/inspiration/inspiration.board';
import { Metadata } from 'next';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';

export const metadata: Metadata = {
  title: brandedTitle('Inspiration'),
  description: '',
};

export default function Page() {
  return <InspirationBoard />;
}
