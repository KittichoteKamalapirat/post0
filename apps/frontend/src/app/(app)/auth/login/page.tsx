export const dynamic = 'force-dynamic';
import { Login } from '@post0/frontend/components/auth/login';
import { Metadata } from 'next';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('Login'),
  description: '',
};
export default async function Auth() {
  return <Login />;
}
