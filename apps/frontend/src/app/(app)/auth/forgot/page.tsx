export const dynamic = 'force-dynamic';
import { Forgot } from '@post0/frontend/components/auth/forgot';
import { Metadata } from 'next';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('Forgot Password'),
  description: '',
};
export default async function Auth() {
  return <Forgot />;
}
