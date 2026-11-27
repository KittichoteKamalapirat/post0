export const dynamic = 'force-dynamic';
import { ForgotReturn } from '@post0/frontend/components/auth/forgot-return';
import { Metadata } from 'next';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';
export const metadata: Metadata = {
  title: brandedTitle('Forgot Password'),
  description: '',
};
export default async function Auth(params: {
  params: Promise<{
    token: string;
  }>;
}) {
  return <ForgotReturn token={(await params.params).token} />;
}
