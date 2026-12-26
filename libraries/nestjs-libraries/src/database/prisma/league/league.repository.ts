import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@post0/nestjs-libraries/database/prisma/prisma.service';

export const GROUP_SIZE = 30;
// On a Monday morning many members are seated at the same moment
const PLACE_RETRIES = 25;
// Members seated for a week by one visit, so that the visit stays short
const SEATED_AT_ONCE = 30;

const isWriteConflict = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  // refused serializable write, or the same member placed twice at once
  (error.code === 'P2034' || error.code === 'P2002');

// Two members placed side by side could both take the last seat of a group.
// The database refuses one of them, and it is placed again.
const retryOnConflict = async <T>(
  write: () => Promise<T>,
  retries: number
): Promise<T> => {
  try {
    return await write();
  } catch (error) {
    if (!retries || !isWriteConflict(error)) {
      throw error;
    }
    await new Promise((done) => setTimeout(done, Math.random() * 100));
    return retryOnConflict(write, retries - 1);
  }
};

const memberSelect = {
  id: true,
  organizationId: true,
  name: true,
  createdAt: true,
  organization: { select: { referredById: true } },
} satisfies Prisma.LeagueMemberSelect;

const weekSelect = {
  week: true,
  tier: true,
  group: true,
} satisfies Prisma.LeagueWeekSelect;

@Injectable()
export class LeagueRepository {
  constructor(private _prisma: PrismaService) {}

  getMember(organizationId: string) {
    return this._prisma.leagueMember.findUnique({
      where: { organizationId },
      select: memberSelect,
    });
  }

  // A workspace joins once. Joining again keeps the first name.
  join(organizationId: string, name: string) {
    return this._prisma.leagueMember.upsert({
      where: { organizationId },
      create: { organizationId, name },
      update: {},
      select: memberSelect,
    });
  }

  rename(organizationId: string, name: string) {
    return this._prisma.leagueMember.updateMany({
      where: { organizationId },
      data: { name },
    });
  }

  // Its weeks go with it
  leave(organizationId: string) {
    return this._prisma.leagueMember.deleteMany({ where: { organizationId } });
  }

  // Members who have no seat in a week yet, who joined first first
  getUnseated(week: string) {
    return this._prisma.leagueMember.findMany({
      where: {
        weeks: { none: { week } },
        organization: { deletedAt: null },
      },
      orderBy: { createdAt: 'asc' },
      take: SEATED_AT_ONCE,
      select: memberSelect,
    });
  }

  getWeek(memberId: string, week: string) {
    return this._prisma.leagueWeek.findUnique({
      where: { memberId_week: { memberId, week } },
      select: weekSelect,
    });
  }

  // The last week the member played before this one
  getWeekBefore(memberId: string, week: string) {
    return this._prisma.leagueWeek.findFirst({
      where: { memberId, week: { lt: week } },
      orderBy: { week: 'desc' },
      select: weekSelect,
    });
  }

  getGroup(week: string, tier: number, group: number) {
    return this._prisma.leagueWeek.findMany({
      // a workspace that was removed is erased later, and is off the board now
      where: {
        week,
        tier,
        group,
        member: { organization: { deletedAt: null } },
      },
      select: {
        member: {
          select: {
            id: true,
            organizationId: true,
            name: true,
            createdAt: true,
          },
        },
      },
    });
  }

  // Seats the member in a week of a tier: with one of `friends` (workspaces)
  // when a friend's group has a free seat, otherwise in the first group that
  // has one, otherwise in a new group.
  placeInWeek(memberId: string, week: string, tier: number, friends: string[]) {
    return retryOnConflict(
      () =>
        this._prisma.$transaction(
          async (tx) => {
            const placed = await tx.leagueWeek.findUnique({
              where: { memberId_week: { memberId, week } },
              select: weekSelect,
            });
            if (placed) {
              return placed;
            }

            const groups = await tx.leagueWeek.groupBy({
              by: ['group'],
              where: { week, tier },
              _count: { _all: true },
              orderBy: { group: 'asc' },
            });
            const free = groups
              .filter((seats) => seats._count._all < GROUP_SIZE)
              .map((seats) => seats.group);
            const withFriend = friends.length
              ? await tx.leagueWeek.findFirst({
                  where: {
                    week,
                    tier,
                    group: { in: free },
                    member: { organizationId: { in: friends } },
                  },
                  orderBy: { createdAt: 'asc' },
                  select: { group: true },
                })
              : null;
            const group =
              withFriend?.group ??
              free[0] ??
              (groups.length ? groups[groups.length - 1].group + 1 : 0);

            return tx.leagueWeek.create({
              data: { memberId, week, tier, group },
              select: weekSelect,
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        ),
      PLACE_RETRIES
    );
  }

  // The workspace that invited this one, and the ones it invited itself
  async getFriends(organizationId: string, referredById: string | null) {
    const invited = await this._prisma.organization.findMany({
      where: { referredById: organizationId, deletedAt: null },
      select: { id: true },
    });
    return [
      ...(referredById ? [referredById] : []),
      ...invited.map((friend) => friend.id),
    ];
  }

  // When each workspace published and when it made that post. A comment
  // under a post is not a post, and neither is one its platform never showed.
  getPublished(organizations: string[], from: Date, to: Date) {
    return this._prisma.post.findMany({
      where: {
        organizationId: { in: organizations },
        state: 'PUBLISHED',
        parentPostId: null,
        deletedAt: null,
        releaseId: { not: null, notIn: ['missing'] },
        publishDate: { gte: from, lte: to },
      },
      select: { organizationId: true, publishDate: true, createdAt: true },
    });
  }
}
