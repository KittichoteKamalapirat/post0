export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { AfterActivate } from '@post0/frontend/components/auth/after.activate';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('- Activate your account'),
  description: '',
};
export default async function Auth() {
  return <AfterActivate />;
}
