import { cache } from 'react';
import { cookies } from 'next/headers';
import { internalFetch } from '@post0/helpers/utils/internal.fetch';

// One lookup per server render, shared by navigation and homepage actions.
export const getSiteAccount = cache(async () => {
  if (!(await cookies()).has('auth')) return null;
  try {
    const response = await internalFetch('/user/self', { cache: 'no-store' });
    if (!response.ok) return null;
    const user = await response.json();
    if (!user?.id || user.post0Guest) return null;
    return {
      initial: (user.name?.trim() || user.email || '?')
        .slice(0, 1)
        .toUpperCase(),
      admin: user.admin === true,
      dashboard: process.env.IS_GENERAL ? '/launches' : '/analytics',
    };
  } catch {
    // Marketing pages must still work when the app API is unavailable.
    return null;
  }
});
