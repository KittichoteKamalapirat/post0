// Run with DATABASE_URL and the matching backend environment.
// pnpm exec ts-node --compiler-options '{"module":"CommonJS"}' scripts/cleanup-guest-workspaces.ts
// --apply soft-deletes empty duplicates. --backfill instead marks nonempty
// guests for optional merge after the claimedGuestById migration. Both default
// to a dry run. No memberships, files or user records are deleted.
import { ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import { Prisma, PrismaClient } from '@prisma/client';
import { isWorkspaceEmpty } from '../libraries/nestjs-libraries/src/database/prisma/organizations/workspace-content';
import { orgPrefix } from '../libraries/nestjs-libraries/src/upload/media.key';

const db = new PrismaClient();
const apply = process.argv.includes('--apply');
const backfill = process.argv.includes('--backfill');
const historical: Prisma.OrganizationWhereInput = {
  name: 'My workspace', post0Guest: false, deletedAt: null,
  createdAt: { lt: new Date('2026-12-15T00:00:00Z') },
  ...(backfill && { claimedGuestById: null }),
};

async function inspect(tx: Prisma.TransactionClient, id: string) {
  const org = await tx.organization.findFirst({
    where: { ...historical, id },
    select: {
      createdAt: true, updatedAt: true,
      users: { select: { userId: true, createdAt: true, disabled: true, role: true } },
    },
  });
  if (!org || org.users.length !== 1) return;
  const owner = org.users[0];
  if (owner.disabled || owner.role !== 'SUPERADMIN' || owner.createdAt <= org.createdAt) return;

  // Guest and workspace were created by the same nested write. The claim
  // removed the guest membership and updated both rows in one transaction.
  const [guests, siblings, older] = await Promise.all([
    tx.user.findMany({
      where: {
        createdAt: org.createdAt, post0Guest: false, deletedAt: null,
        email: { startsWith: 'guest-', endsWith: '@guest.post0.invalid' },
        organizations: { none: {} }, authIdentities: { none: {} },
      },
      select: { updatedAt: true },
    }),
    tx.organization.count({ where: { createdAt: org.createdAt } }),
    tx.userOrganization.findFirst({
      where: {
        userId: owner.userId, role: 'SUPERADMIN', disabled: false,
        createdAt: { lt: org.createdAt },
        organization: { deletedAt: null, post0Guest: false },
        user: { activated: true, deletedAt: null, post0Guest: false },
      },
      select: { id: true },
    }),
  ]);
  if (!older || siblings !== 1 || guests.length !== 1) return;
  const claimTime = owner.createdAt.getTime();
  if (![org.updatedAt, guests[0].updatedAt].every(date =>
    Math.abs(date.getTime() - claimTime) <= 1000
  )) return;
  return { ownerId: owner.userId, empty: await isWorkspaceEmpty(tx, id) };
}

function env(name: string) {
  const value = process.env[name];
  if (!value) throw new Error('Missing configuration');
  return value;
}

async function billingClear(id: string) {
  const project = encodeURIComponent(env('POST0_REVENUECAT_PROJECT_ID'));
  const customer = encodeURIComponent('workspace:' + id);
  for (const environment of ['production', 'sandbox']) {
    const url = 'https://api.revenuecat.com/v2/projects/' + project +
      '/customers/' + customer + '/subscriptions?environment=' + environment;
    const response = await fetch(url, {
      headers: { Authorization: 'Bearer ' + env('POST0_REVENUECAT_SECRET_KEY') },
      signal: AbortSignal.timeout(10000),
    });
    const body = await response.json();
    if (response.status === 404 && /customer/i.test(body.message || '')) continue;
    if (!response.ok || !Array.isArray(body.items) || body.items.length || body.next_page) {
      console.log('Skipped due to billing history or unverifiable billing', environment, response.status);
      return false;
    }
  }
  return true;
}

async function storageClear(id: string) {
  if (env('STORAGE_PROVIDER') !== 'cloudflare') return false;
  const s3 = new S3Client({
    endpoint: 'https://' + env('CLOUDFLARE_ACCOUNT_ID') + '.r2.cloudflarestorage.com',
    region: env('CLOUDFLARE_REGION'),
    credentials: {
      accessKeyId: env('CLOUDFLARE_ACCESS_KEY'),
      secretAccessKey: env('CLOUDFLARE_SECRET_ACCESS_KEY'),
    },
  });
  try {
    const page = await s3.send(new ListObjectsV2Command({
      Bucket: env('CLOUDFLARE_BUCKETNAME'), Prefix: orgPrefix(id), MaxKeys: 1,
    }));
    return page.KeyCount === 0 && !page.IsTruncated;
  } finally {
    s3.destroy();
  }
}

async function main() {
  if (process.argv.slice(2).some(arg => !['--apply', '--backfill'].includes(arg))) {
    throw new Error('Unknown flag');
  }
  const rows = await db.organization.findMany({ where: historical, select: { id: true } });
  let eligible = 0;
  let changed = 0;
  for (const { id } of rows) {
    const candidate = await inspect(db, id);
    if (!candidate || candidate.empty === backfill) continue;
    if (!await billingClear(id)) continue;
    if (!backfill && !await storageClear(id)) {
      console.log('Skipped due to stored objects or unsupported storage');
      continue;
    }
    eligible++;
    if (!apply) continue;
    await db.$transaction(async tx => {
      const fresh = await inspect(tx, id);
      if (!fresh || fresh.ownerId !== candidate.ownerId || fresh.empty !== candidate.empty) {
        throw new Error('Workspace changed');
      }
      await tx.organization.update({
        where: { id, deletedAt: null },
        data: backfill ? { claimedGuestById: fresh.ownerId } : { deletedAt: new Date(), apiKey: null },
        select: { id: true },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 15000 });
    changed++;
  }
  console.log({ apply, backfill, eligible, changed });
}

main().catch(error => {
  console.error('Guest cleanup failed', error.name, error.code);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
