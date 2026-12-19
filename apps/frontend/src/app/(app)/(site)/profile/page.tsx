import { Profile } from '@post0/frontend/components/settings/profile';
import { brandedTitle } from '@post0/helpers/configuration/brand.config';

export const metadata = { title: brandedTitle('My profile') };

export default function ProfilePage() {
  return <Profile />;
}
