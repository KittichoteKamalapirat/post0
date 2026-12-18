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
  signatures: { none: {} },
  tags: { none: {} },
  thirdParty: { none: {} },
  usedCodes: { none: {} },
  webhooks: { none: {} },
  oauthApp: { none: {} },
  oauthAuthorizations: { none: {} },
};

// What a guest workspace brings along when it is merged into an account: the
// links the account has not saved itself. A link both saved stays with the
// guest and goes with it, the account's own save wins.
export async function carriedInspirations(
  tx: Prisma.TransactionClient,
  sourceId: string,
  targetId: string
) {
  const own = await tx.inspiration.findMany({
    where: { organizationId: targetId },
    select: { url: true },
  });
  const saved = new Set(own.map((inspiration) => inspiration.url));
  const guest = await tx.inspiration.findMany({
    where: { organizationId: sourceId },
    select: { id: true, url: true, cover: true },
  });

  return guest.filter((inspiration) => !saved.has(inspiration.url));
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
