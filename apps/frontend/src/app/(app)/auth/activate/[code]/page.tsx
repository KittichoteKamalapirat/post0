export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { AfterActivate } from '@gitroom/frontend/components/auth/after.activate';
import { brandedTitle } from '@gitroom/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('- Activate your account'),
  description: '',
};
export default async function Auth() {
  return <AfterActivate />;
}
