import { Provider, User } from '@prisma/client';

export type ExternalIdentityProvider = Exclude<Provider, 'LOCAL'>;

type ExternalEmailDetails = {
  address: string;
  hostedDomain?: string;
  delivery: 'direct' | 'relay' | 'none';
};

export type ExternalEmailEvidence = ExternalEmailDetails &
  (
    | { verified: true; authority: 'authoritative' }
    | { verified: boolean; authority: 'non-authoritative' }
  );

export type ExternalIdentity = {
  provider: ExternalIdentityProvider;
  namespace: string;
  subject: string;
  email?: ExternalEmailEvidence;
};

export type ProviderIdentity = Omit<ExternalIdentity, 'provider'>;

export type ExternalAccountCreation = {
  company: string;
  ip: string;
  userAgent: string;
};

export type AccountResolution =
  | { outcome: 'authenticated'; user: User }
  | { outcome: 'linked'; user: User }
  | { outcome: 'created'; user: User; organizationId: string }
  | { outcome: 'registrationRequired' }
  | { outcome: 'proofRequired' };

export const AUTH_IDENTITY_NAMESPACES = {
  GOOGLE: 'https://accounts.google.com',
  APPLE: 'https://appleid.apple.com',
  GITHUB: 'https://github.com',
  FARCASTER: 'https://farcaster.xyz',
  WALLET: 'solana:mainnet',
} as const;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function googleEmailEvidence(
  email: string,
  verified: boolean,
  hostedDomain?: string | null
): ExternalEmailEvidence {
  const address = normalizeEmail(email);
  const domain = address.split('@')[1] || '';
  const normalizedHostedDomain = hostedDomain?.trim().toLowerCase();
  const authoritative =
    verified &&
    (domain === 'gmail.com' ||
      (!!normalizedHostedDomain && normalizedHostedDomain === domain));

  const details: ExternalEmailDetails = {
    address,
    ...(normalizedHostedDomain ? { hostedDomain: normalizedHostedDomain } : {}),
    delivery: 'direct',
  };

  return authoritative
    ? { ...details, verified: true, authority: 'authoritative' }
    : { ...details, verified, authority: 'non-authoritative' };
}

export function appleEmailEvidence(
  email: string,
  verified: boolean
): ExternalEmailEvidence {
  const address = normalizeEmail(email);
  const domain = address.split('@')[1] || '';
  const relay =
    domain === 'privaterelay.appleid.com' || domain === 'private.icloud.com';

  const details: ExternalEmailDetails = {
    address,
    delivery: relay ? 'relay' : 'direct',
  };

  return verified
    ? { ...details, verified: true, authority: 'authoritative' }
    : { ...details, verified: false, authority: 'non-authoritative' };
}
