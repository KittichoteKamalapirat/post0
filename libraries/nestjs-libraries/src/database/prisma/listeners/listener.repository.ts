import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@post0/nestjs-libraries/database/prisma/prisma.service';
import { FoundConversation } from '@post0/nestjs-libraries/listening/listening.source.interface';

const PAGE_SIZE = 30;

export const isWriteConflict = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2034';

// The database refuses one of two serializable writes made side by side, also
// for different workspaces while the tables are small. The pause is random so
// that the two do not meet again.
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
    await new Promise((done) => setTimeout(done, Math.random() * 25));
    return retryOnConflict(write, retries - 1);
  }
};

const runSelect = {
  id: true,
  day: true,
  finishedAt: true,
  error: true,
  unavailable: true,
  _count: { select: { items: true } },
} satisfies Prisma.ListenerRunSelect;

const listenerSelect = {
  id: true,
  name: true,
  description: true,
  questions: true,
  active: true,
  runs: { select: runSelect, orderBy: { day: 'desc' as const }, take: 1 },
} satisfies Prisma.ListenerSelect;

// What the job needs to know of a listener and its workspace, nothing more
const jobListenerSelect = {
  organizationId: true,
  description: true,
  questions: true,
  active: true,
  deletedAt: true,
  organization: { select: { deletedAt: true } },
} satisfies Prisma.ListenerSelect;

const matchSelect = {
  id: true,
  listenerId: true,
  url: true,
  title: true,
  snippet: true,
  score: true,
  idea: true,
  usedAt: true,
  createdAt: true,
} satisfies Prisma.ListenerItemSelect;

export type ListenerRunRow = Prisma.ListenerRunGetPayload<{
  select: typeof runSelect;
}>;

export type ListenerRow = Prisma.ListenerGetPayload<{
  select: typeof listenerSelect;
}>;

export type JobListener = Prisma.ListenerGetPayload<{
  select: typeof jobListenerSelect;
}>;

export type ListenerMatchRow = Prisma.ListenerItemGetPayload<{
  select: typeof matchSelect;
}>;

export type ListenerValues = {
  name: string;
  description: string;
  questions: string[];
  active: boolean;
};

export type FoundItem = FoundConversation & { source: string };

@Injectable()
export class ListenerRepository {
  constructor(private _prisma: PrismaService) {}

  list(organizationId: string) {
    return this._prisma.listener.findMany({
      where: { organizationId, deletedAt: null },
      select: listenerSelect,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  getById(organizationId: string, id: string) {
    return this._prisma.listener.findFirst({
      where: { id, organizationId, deletedAt: null },
      select: listenerSelect,
    });
  }

  // Undefined at the limit. Of two creates at once for the last slot, one
  // fails with a write conflict and finds the limit when asked again.
  create(
    organizationId: string,
    values: ListenerValues & { runMinute?: number },
    limit: number
  ) {
    return retryOnConflict(
      () =>
        this._prisma.$transaction(
          async (tx) => {
            const count = await tx.listener.count({
              where: { organizationId, deletedAt: null },
            });
            if (count >= limit) {
              return undefined;
            }

            return tx.listener.create({
              data: { organizationId, ...values },
              select: listenerSelect,
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        ),
      1
    );
  }

  update(organizationId: string, id: string, values: ListenerValues) {
    return this._prisma.listener.updateMany({
      where: { id, organizationId, deletedAt: null },
      data: values,
    });
  }

  remove(organizationId: string, id: string) {
    return this._prisma.listener.updateMany({
      where: { id, organizationId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  }

  pauseAll(organizationId: string) {
    return this._prisma.listener.updateMany({
      where: { organizationId, active: true },
      data: { active: false },
    });
  }

  due(day: string, minute: number, take: number) {
    return this._prisma.listener.findMany({
      where: {
        active: true,
        deletedAt: null,
        organization: { deletedAt: null },
        runs: { none: { day, finishedAt: { not: null } } },
        // A run left open is picked up again whatever the minute
        OR: [
          { runMinute: { lte: minute } },
          { runs: { some: { day, finishedAt: null } } },
        ],
      },
      select: { id: true, organizationId: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take,
    });
  }

  // Runs a workspace opened that day, removed listeners included, so removing
  // one and adding it again buys nothing
  countRuns(
    organizationId: string,
    day: string,
    db: Prisma.TransactionClient = this._prisma
  ) {
    return db.listenerRun.count({
      where: { day, listener: { organizationId } },
    });
  }

  // The day's run: created, found, or reopened when it had failed. Calls at
  // the same time get the same row. None once the workspace has `limit` runs.
  async openRun(
    organizationId: string,
    listenerId: string,
    day: string,
    limit: number
  ) {
    const where = { listenerId_day: { listenerId, day } };
    await retryOnConflict(async () => {
      if (
        await this._prisma.listenerRun.findUnique({
          where,
          select: { id: true },
        })
      ) {
        return;
      }

      await this._prisma.$transaction(
        async (tx) => {
          if ((await this.countRuns(organizationId, day, tx)) < limit) {
            await tx.listenerRun.createMany({
              data: [{ listenerId, day }],
              skipDuplicates: true,
            });
          }
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      );
    }, 3);
    await this._prisma.listenerRun.updateMany({
      where: { listenerId, day, error: { not: null } },
      data: { finishedAt: null, error: null },
    });

    return this._prisma.listenerRun.findUnique({ where, select: runSelect });
  }

  getRun(id: string) {
    return this._prisma.listenerRun.findUnique({
      where: { id },
      select: {
        id: true,
        listenerId: true,
        searchedAt: true,
        finishedAt: true,
        listener: { select: jobListenerSelect },
      },
    });
  }

  // Together, so a run that says it searched has its items
  saveFound(
    run: { id: string; listenerId: string },
    found: FoundItem[],
    unavailable: string[]
  ) {
    return this._prisma.$transaction([
      this._prisma.listenerItem.createMany({
        data: found.map((item) => ({
          ...item,
          listenerId: run.listenerId,
          runId: run.id,
        })),
        skipDuplicates: true,
      }),
      this._prisma.listenerRun.update({
        where: { id: run.id },
        data: { searchedAt: new Date(), unavailable },
        select: { id: true },
      }),
    ]);
  }

  // Nothing waits for a listener that was paused or removed
  waiting(listenerId: string, take: number) {
    return this._prisma.listenerItem.findMany({
      where: {
        listenerId,
        score: null,
        listener: { active: true, deletedAt: null },
      },
      select: { id: true, title: true, snippet: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take,
    });
  }

  saveScores(scores: { id: string; score: number; idea: string | null }[]) {
    return this._prisma.$transaction(
      scores.map(({ id, score, idea }) =>
        this._prisma.listenerItem.updateMany({
          where: { id, score: null },
          data: { score, idea },
        })
      )
    );
  }

  finishRun(id: string, error: string | null) {
    return this._prisma.listenerRun.updateMany({
      where: { id, finishedAt: null },
      data: { finishedAt: new Date(), error },
    });
  }

  dropRejected(listenerId: string, before: Date) {
    return this._prisma.listenerItem.deleteMany({
      where: {
        listenerId,
        score: { not: null },
        idea: null,
        createdAt: { lt: before },
      },
    });
  }

  async matches(
    organizationId: string,
    listenerId: string | undefined,
    page: number
  ) {
    const where: Prisma.ListenerItemWhereInput = {
      ...(listenerId ? { listenerId } : {}),
      idea: { not: null },
      dismissedAt: null,
      listener: { organizationId, deletedAt: null },
    };

    const [count, results] = await Promise.all([
      this._prisma.listenerItem.count({ where }),
      this._prisma.listenerItem.findMany({
        where,
        select: matchSelect,
        orderBy: [{ run: { day: 'desc' } }, { score: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
    ]);

    return { pages: Math.ceil(count / PAGE_SIZE), results };
  }

  getMatch(organizationId: string, id: string) {
    return this._prisma.listenerItem.findFirst({
      where: {
        id,
        idea: { not: null },
        listener: { organizationId, deletedAt: null },
      },
      select: matchSelect,
    });
  }

  updateMatch(
    organizationId: string,
    id: string,
    data: { usedAt?: Date | null; dismissedAt?: Date | null }
  ) {
    return this._prisma.listenerItem.updateMany({
      where: { id, listener: { organizationId, deletedAt: null } },
      data,
    });
  }
}
