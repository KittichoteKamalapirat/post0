import { Injectable } from '@nestjs/common';
import { PrismaRepository } from '@post0/nestjs-libraries/database/prisma/prisma.service';

@Injectable()
export class WeeklyResultRepository {
  constructor(private _organization: PrismaRepository<'organization'>) {}

  // The workspaces that published since `from` and had no result after
  // `before`, each with the channels to read and the time zone of its owner
  getWorkspaces(providers: string[], from: Date, before: Date) {
    const channels = {
      type: 'social',
      providerIdentifier: { in: providers },
      disabled: false,
      deletedAt: null,
      refreshNeeded: false,
      inBetweenSteps: false,
      posts: {
        some: {
          state: 'PUBLISHED' as const,
          parentPostId: null,
          deletedAt: null,
          publishDate: { gte: from },
        },
      },
    };
    return this._organization.model.organization.findMany({
      where: {
        deletedAt: null,
        OR: [{ weeklyResultAt: null }, { weeklyResultAt: { lt: before } }],
        Integration: { some: channels },
      },
      orderBy: { weeklyResultAt: { sort: 'asc', nulls: 'first' } },
      select: {
        id: true,
        Integration: { where: channels, select: { id: true } },
        users: {
          where: { role: 'SUPERADMIN', disabled: false },
          orderBy: { createdAt: 'asc' },
          take: 1,
          select: { user: { select: { timezoneName: true } } },
        },
      },
    });
  }

  // False when the workspace already had its result after `before`
  async claim(id: string, before: Date, now: Date) {
    const { count } = await this._organization.model.organization.updateMany({
      where: {
        id,
        OR: [{ weeklyResultAt: null }, { weeklyResultAt: { lt: before } }],
      },
      data: { weeklyResultAt: now },
    });
    return count > 0;
  }
}
