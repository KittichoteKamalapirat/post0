import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { carriedInspirations, unusedWorkspace } from './workspace-content';
import { relocateWorkspaceFiles } from '@post0/nestjs-libraries/upload/workspace-files';
import { erasedChannelData } from '../integrations/integration.repository';

export type DeletionImpact = { channels: number; scheduledPosts: number };
const lastWorkspace = 'You can’t delete your only workspace. Join another workspace first.';

const serializable = {
  isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
};

@Injectable()
export class WorkspaceRepository {
  constructor(private readonly db: PrismaService) {}

  private async inspect(
    tx: Prisma.TransactionClient,
    userId: string,
    orgId: string
  ) {
    const active: Prisma.OrganizationWhereInput = {
      deletedAt: null,
      post0Guest: false,
      users: {
        some: {
          userId,
          disabled: false,
          user: { post0Guest: false, deletedAt: null },
        },
      },
    };
    const current = await tx.organization.findFirst({
      where: { ...active, id: orgId },
      select: {
        users: { select: { userId: true, role: true } },
        subscription: { select: { deletedAt: true } },
        _count: {
          select: {
            Integration: { where: { deletedAt: null } },
            post: { where: { deletedAt: null, state: 'QUEUE' } },
            media: { where: { deletedAt: null, status: 'processing' } },
            oauthApp: { where: { deletedAt: null } },
          },
        },
      },
    });
    if (
      !current?.users.some(
        (u) => u.userId === userId && u.role === 'SUPERADMIN'
      )
    ) {
      throw new ForbiddenException('Only the workspace owner can do that.');
    }
    const fallback = await tx.organization.findFirst({
      where: { ...active, id: { not: orgId } },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    const counts = current._count;
    let deleteBlocked: string | null = null;
    if (!fallback) deleteBlocked = lastWorkspace;
    else if (current.users.length !== 1)
      deleteBlocked = 'Remove other members before deleting this workspace.';
    else if (current.subscription && !current.subscription.deletedAt)
      deleteBlocked = 'Wait for your subscription to expire first.';
    else if (counts.media) deleteBlocked = 'Wait for uploads to finish.';
    else if (counts.oauthApp)
      deleteBlocked = 'Remove connected OAuth apps first.';
    return {
      deleteBlocked, fallback,
      impact: { channels: counts.Integration, scheduledPosts: counts.post },
    };
  }

  // A claimed guest is eligible only while it contains portable content.
  // Never move publishing jobs, credentials into a team, or billing ownership.
  private async sources(
    tx: Prisma.TransactionClient,
    userId: string,
    orgId: string
  ) {
    const solo = {
      some: { userId, role: 'SUPERADMIN' as const, disabled: false },
      every: { userId },
    };
    const target = await tx.organization.findFirst({
      where: { id: orgId, users: solo, post0Guest: false, deletedAt: null },
      select: { Integration: { select: { internalId: true } } },
    });
    if (!target) return [];
    return tx.organization.findMany({
      where: {
        ...unusedWorkspace,
        id: { not: orgId },
        post0Guest: false,
        claimedGuestById: userId,
        users: solo,
        Integration: {
          none: {
            OR: [
              {
                internalId: { in: target.Integration.map((i) => i.internalId) },
              },
              { inBetweenSteps: true },
              { customerId: { not: null } },
            ],
          },
        },
        post: {
          every: {
            state: 'DRAFT',
            post0BatchId: null,
            submittedForOrderId: null,
          },
        },
        media: { none: { status: 'processing' } },
        notifications: undefined,
        inspirations: undefined,
        OR: [
          { Integration: { some: { deletedAt: null } } },
          { media: { some: { deletedAt: null } } },
          { post: { some: { deletedAt: null } } },
          { inspirations: { some: { deletedAt: null } } },
        ],
      },
      select: { id: true, name: true },
    });
  }

  actions(userId: string, orgId: string) {
    return this.db.$transaction(async (tx) => {
      const { deleteBlocked, impact } = await this.inspect(tx, userId, orgId);
      return {
        orgId,
        deleteBlocked,
        impact,
        mergeSources: await this.sources(tx, userId, orgId),
      };
    });
  }

  async merges(userId: string, orgId: string) {
    const owner = await this.db.userOrganization.findFirst({
      where: {
        userId,
        organizationId: orgId,
        disabled: false,
        role: 'SUPERADMIN',
        organization: { deletedAt: null, post0Guest: false },
      },
      select: { id: true },
    });
    if (!owner) return { orgId, sourceIds: [] as string[] };
    const sources = await this.db.organization.findMany({
      where: {
        mergedIntoId: orgId,
        deletedAt: { not: null },
        claimedGuestById: userId,
      },
      select: { id: true },
    });
    return { orgId, sourceIds: sources.map((s) => s.id) };
  }

  dueErasures() {
    return this.db.organization.findMany({
      where: { deletedAt: { not: null }, erasureDueAt: { lte: new Date() } },
      orderBy: { erasureDueAt: 'asc' },
      take: 20,
      select: { id: true },
    });
  }

  async claimErasure(id: string) {
    const lease = await this.db.organization.updateMany({
      where: {
        id,
        deletedAt: { not: null },
        erasureDueAt: { lte: new Date() },
      },
      data: { erasureDueAt: new Date(Date.now() + 15 * 60_000) },
    });
    return lease.count === 1;
  }

  finishErasure(id: string) {
    return this.db.organization.updateMany({
      where: { id, deletedAt: { not: null } },
      data: { erasureDueAt: null },
    });
  }

  private async retire(
    tx: Prisma.TransactionClient,
    id: string,
    userId: string,
    mergedIntoId?: string
  ) {
    await tx.organization.update({
      where: { id, deletedAt: null, post0Guest: false },
      data: {
        deletedAt: new Date(),
        apiKey: null,
        mergedIntoId,
        erasureDueAt: new Date(),
      },
      select: { id: true },
    });
    await tx.userOrganization.delete({
      where: { userId_organizationId: { userId, organizationId: id } },
    });
    await tx.oAuthAuthorization.deleteMany({ where: { organizationId: id } });
  }

  remove(userId: string, orgId: string, confirmed?: DeletionImpact) {
    return this.db.$transaction(async (tx) => {
      const { deleteBlocked, fallback, impact } = await this.inspect(tx, userId, orgId);
      if (deleteBlocked || !fallback) throw new ConflictException(deleteBlocked || lastWorkspace);
      // Older clients could only confirm a workspace with no channels or scheduled posts.
      if ((confirmed?.channels ?? 0) !== impact.channels ||
          (confirmed?.scheduledPosts ?? 0) !== impact.scheduledPosts) {
        throw new ConflictException('Channels or scheduled posts changed. Review the workspace and try again.');
      }

      // Stop dispatch and clear credentials even if storage cleanup needs a retry.
      const where: { organizationId: string; deletedAt: null } = { organizationId: orgId, deletedAt: null };
      const deletedAt = new Date();
      const cancelled = await tx.post.updateManyAndReturn({
        where: { ...where, state: 'QUEUE' }, data: { deletedAt }, select: { id: true },
      });
      await tx.integration.updateMany({
        where, data: { ...erasedChannelData, deletedAt, disabled: true },
      });
      await this.retire(tx, orgId, userId);
      return { nextId: fallback.id, cancelled };
    }, serializable);
  }

  merge(userId: string, orgId: string, sourceId: string) {
    return this.db.$transaction(
      async (tx) => {
        const sources = await this.sources(tx, userId, orgId);
        if (!sources.some((s) => s.id === sourceId)) {
          throw new ConflictException(
            'This guest workspace can no longer be merged.'
          );
        }
        const where = { organizationId: sourceId };
        const data = { organizationId: orgId };
        await relocateWorkspaceFiles(tx, sourceId, orgId);
        await tx.integration.updateMany({ where, data });
        await tx.post.updateMany({ where, data });
        await tx.media.updateMany({ where, data });
        await tx.hookScore.updateMany({ where, data });
        const carried = await carriedInspirations(tx, sourceId, orgId);
        // a workspace holds a link once, the account's removed ones make room
        await tx.inspiration.deleteMany({
          where: {
            organizationId: orgId,
            url: { in: carried.map(({ url }) => url) },
          },
        });
        await tx.inspiration.updateMany({
          where: { id: { in: carried.map(({ id }) => id) } },
          data,
        });
        await tx.organization.updateMany({
          where: {
            mergedIntoId: sourceId,
            claimedGuestById: userId,
            deletedAt: { not: null },
          },
          data: { mergedIntoId: orgId },
        });
        await this.retire(tx, sourceId, userId, orgId);
      },
      { ...serializable, timeout: 60000 }
    );
  }
}
