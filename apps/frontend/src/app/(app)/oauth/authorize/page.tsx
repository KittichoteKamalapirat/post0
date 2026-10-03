import { OAuthAuthorize } from '@gitroom/frontend/components/oauth/authorize.component';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

export default async function OAuthAuthorizePage() {
  const auth = (await cookies()).get('auth');
  return <OAuthAuthorize logged={!!auth?.name} />;
}
