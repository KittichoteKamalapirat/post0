import { Prisma } from '@prisma/client';

// A disconnected channel or a soft-deleted draft is still evidence of use.
// Never automatically retire a workspace on the basis of a visible count.
export const unusedWorkspace: Prisma.OrganizationWhereInput = {
  deletedAt: null,
  paymentId: null,
  subscription: null,
  post0Account: null,
  post0Batches: { none: {} },
  isTrailing: false,
  streakSince: null,
  description: null,
  channelGroups: { equals: [] },
  channelGroupsRevision: 0,
  autoPost: { none: {} },
  Comments: { none: {} },
  credits: { none: {} },
  creditPurchases: { none: {} },
  clippings: { none: {} },
  customers: { none: {} },
  errors: { none: {} },
  github: { none: {} },
  inspirations: { none: {} },
  Integration: { none: {} },
  media: { none: {} },
  buyerOrganization: { none: {} },
  notifications: { none: {} },
  plugs: { none: {} },
  post: { none: {} },
  submittedPost: { none: {} },
  sets: { none: {} },
  seoChecks: { none: {} },
  seoLookups: { none: {} },
  seoPlanDone: { none: {} },
  seoRankTrackers: { none: {} },
  seoSiteAudits: { none: {} },
  seoSiteSnapshots: { none: {} },
  seoStrengthReadings: { none: {} },
  seoStrengthSites: { none: {} },
  seoTrackers: { none: {} },
  seoWebsite: null,
  signatures: { none: {} },
  tags: { none: {} },
  thirdParty: { none: {} },
  usedCodes: { none: {} },
  videoProjects: { none: {} },
  webhooks: { none: {} },
  oauthApp: { none: {} },
  oauthAuthorizations: { none: {} },
  listeners: { none: {} },
  leagueMember: null,
  launchpadProducts: { none: {} },
};

// What a guest workspace brings along when it is merged into an account: the
// links the account has not saved itself. A link both saved stays with the
// guest and goes with it, the account's own save wins. A link the account
// removed is carried when the guest still has it, so nothing on the guest's
// list is lost.
export async function carriedInspirations(
  tx: Prisma.TransactionClient,
  sourceId: string,
  targetId: string
) {
  const own = await tx.inspiration.findMany({
    where: { organizationId: targetId },
    select: { url: true, deletedAt: true },
  });
  const known = new Map(own.map((row) => [row.url, row]));
  const guest = await tx.inspiration.findMany({
    where: { organizationId: sourceId },
    select: { id: true, url: true, cover: true, deletedAt: true },
  });

  return guest.filter(({ url, deletedAt }) => {
    const same = known.get(url);
    return !same || (same.deletedAt && !deletedAt);
  });
}

export async function isWorkspaceEmpty(
  tx: Prisma.TransactionClient,
  orgId: string
) {
  const workspace = await tx.organization.findFirst({
    where: { id: orgId, ...unusedWorkspace },
    select: { _count: { select: { users: true } } },
  });
  return workspace?._count.users === 1;
}
