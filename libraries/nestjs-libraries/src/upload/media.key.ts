import { randomUUID } from 'crypto';

export const orgPrefix = (orgId: string) => `orgs/${orgId}/`;

export const newMediaKey = (extension: string, orgId?: string) =>
  `${orgId ? orgPrefix(orgId) : 'shared/'}${randomUUID()}.${extension.replace(/^\./, '')}`;

export const mediaKeyFromUrl = (url: string) =>
  decodeURIComponent(new URL(url).pathname.replace(/^\/+/, ''));

export const keyBelongsToOrg = (key: unknown, orgId: string) =>
  typeof key === 'string' &&
  key.startsWith(orgPrefix(orgId)) &&
  !key.split('/').includes('..');
