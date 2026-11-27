export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { Activate } from '@post0/frontend/components/auth/activate';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('- Activate your account'),
  description: '',
};
export default async function Auth() {
  return <Activate />;
}
