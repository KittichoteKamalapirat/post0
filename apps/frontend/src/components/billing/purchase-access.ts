type BillingUser = { id: string; post0Guest: boolean; role?: string };

export function canPurchase(user?: BillingUser | null): user is BillingUser {
  return !!user?.id && user.post0Guest === false && user.role === 'SUPERADMIN';
}
