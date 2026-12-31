import { Injectable } from '@nestjs/common';
import { PrismaRepository } from '@post0/nestjs-libraries/database/prisma/prisma.service';

@Injectable()
export class MilestonesRepository {
  constructor(
    private _integration: PrismaRepository<'integration'>,
    private _postViewMilestone: PrismaRepository<'postViewMilestone'>,
    private _channelMilestoneCheck: PrismaRepository<'channelMilestoneCheck'>
  ) {}

  // The channels that published something since `from`, with the time zone of
  // the owner of their workspace
  getChannels(providers: string[], from: Date) {
    return this._integration.model.integration.findMany({
      where: {
        type: 'social',
        providerIdentifier: { in: providers },
        disabled: false,
        deletedAt: null,
        refreshNeeded: false,
        inBetweenSteps: false,
        organization: { deletedAt: null },
        posts: {
          some: {
            state: 'PUBLISHED',
            parentPostId: null,
            deletedAt: null,
            publishDate: { gte: from },
          },
        },
      },
      select: {
        id: true,
        milestoneCheck: { select: { checkedAt: true } },
        organization: {
          select: {
            id: true,
            users: {
              where: { role: 'SUPERADMIN', disabled: false },
              orderBy: { createdAt: 'asc' },
              take: 1,
              select: { user: { select: { timezoneName: true } } },
            },
          },
        },
      },
    });
  }

  saveCheck(integrationId: string, checkedAt: Date) {
    return this._channelMilestoneCheck.model.channelMilestoneCheck.upsert({
      where: { integrationId },
      create: { integrationId, checkedAt },
      update: { checkedAt },
    });
  }

  // False when the post was already known to have passed this mark
  async claimMark(postId: string, mark: number) {
    const created =
      await this._postViewMilestone.model.postViewMilestone.createMany({
        data: [{ postId, mark }],
        skipDuplicates: true,
      });
    if (created.count) {
      return true;
    }
    const raised =
      await this._postViewMilestone.model.postViewMilestone.updateMany({
        where: { postId, mark: { lt: mark } },
        data: { mark },
      });
    return raised.count > 0;
  }

  getMarks(postIds: string[]) {
    return this._postViewMilestone.model.postViewMilestone.findMany({
      where: { postId: { in: postIds } },
    });
  }
}
