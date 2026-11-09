import { OAuthAuthorize } from '@gitroom/frontend/components/oauth/authorize.component';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

// signed-out visitors get the page too (it offers to sign in)
export default async function OAuthAuthorizePage() {
  const get = (await cookies()).get('auth');
  return <OAuthAuthorize logged={!!get?.name} />;
}
