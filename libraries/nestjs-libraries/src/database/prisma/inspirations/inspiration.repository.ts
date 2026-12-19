import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@post0/nestjs-libraries/database/prisma/prisma.service';

const PAGE_SIZE = 30;

// Channels that were disconnected are left out, their id is gone for the user
export const inspirationSelect = {
  id: true,
  url: true,
  platform: true,
  title: true,
  author: true,
  cover: true,
  note: true,
  usedAt: true,
  createdAt: true,
  deletedAt: true,
  channels: {
    where: { integration: { deletedAt: null as null } },
    select: { integrationId: true },
  },
} satisfies Prisma.InspirationSelect;

export type InspirationRow = Prisma.InspirationGetPayload<{
  select: typeof inspirationSelect;
}>;

export type InspirationFilters = {
  platform?: string;
  channelId?: string;
  unused?: boolean;
  search?: string;
};

export type InspirationValues = {
  platform: string;
  url: string;
  title?: string;
  author?: string;
  cover?: string;
  note?: string;
};

const channelRows = (inspirationId: string, channelIds: string[]) =>
  channelIds.map((integrationId) => ({ inspirationId, integrationId }));

@Injectable()
export class InspirationRepository {
  constructor(private _prisma: PrismaService) {}

  async list(
    organizationId: string,
    filters: InspirationFilters,
    page: number
  ) {
    const search = filters.search?.trim();
    const where: Prisma.InspirationWhereInput = {
      organizationId,
      deletedAt: null,
      ...(filters.platform ? { platform: filters.platform } : {}),
      ...(filters.channelId
        ? {
            channels: {
              some: {
                integrationId: filters.channelId,
                integration: { deletedAt: null },
              },
            },
          }
        : {}),
      ...(filters.unused ? { usedAt: null } : {}),
      ...(search
        ? {
            OR: ['title', 'author', 'note', 'url'].map((field) => ({
              [field]: { contains: search, mode: 'insensitive' as const },
            })),
          }
        : {}),
    };

    const [count, results] = await Promise.all([
      this._prisma.inspiration.count({ where }),
      this._prisma.inspiration.findMany({
        where,
        select: inspirationSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
    ]);

    return { pages: Math.ceil(count / PAGE_SIZE), results };
  }

  getById(organizationId: string, id: string) {
    return this._prisma.inspiration.findFirst({
      where: { id, organizationId },
      select: inspirationSelect,
    });
  }

  getByUrl(organizationId: string, url: string) {
    return this._prisma.inspiration.findUnique({
      where: { organizationId_url: { organizationId, url } },
      select: inspirationSelect,
    });
  }

  async connectedChannelIds(organizationId: string, ids: string[]) {
    const channels = await this._prisma.integration.findMany({
      where: { id: { in: ids }, organizationId, deletedAt: null },
      select: { id: true },
    });

    return channels.map((channel) => channel.id);
  }

  create(
    organizationId: string,
    values: InspirationValues,
    channelIds: string[]
  ) {
    return this._prisma.inspiration.create({
      data: {
        organizationId,
        ...values,
        channels: {
          create: channelIds.map((integrationId) => ({ integrationId })),
        },
      },
      select: inspirationSelect,
    });
  }

  // A removed link saved again starts over as a new save. Only the request
  // that finds it still removed wins, so two saves at once revive it once.
  revive(
    organizationId: string,
    id: string,
    values: InspirationValues,
    channelIds: string[]
  ) {
    return this._prisma.$transaction(async (tx) => {
      const { count } = await tx.inspiration.updateMany({
        where: { id, organizationId, deletedAt: { not: null } },
        data: {
          ...values,
          note: values.note ?? null,
          deletedAt: null,
          createdAt: new Date(),
          usedAt: null,
        },
      });
      if (!count) {
        return false;
      }

      await tx.inspirationChannels.deleteMany({ where: { inspirationId: id } });
      await tx.inspirationChannels.createMany({
        data: channelRows(id, channelIds),
      });
      return true;
    });
  }

  update(
    organizationId: string,
    id: string,
    data: { note?: string | null; usedAt?: Date | null },
    channelIds?: string[]
  ) {
    return this._prisma.$transaction(async (tx) => {
      const { count } = await tx.inspiration.updateMany({
        where: { id, organizationId, deletedAt: null },
        data,
      });
      if (!count) {
        return false;
      }

      if (channelIds) {
        await tx.inspirationChannels.deleteMany({
          where: { inspirationId: id },
        });
        await tx.inspirationChannels.createMany({
          data: channelRows(id, channelIds),
        });
      }
      return true;
    });
  }

  remove(organizationId: string, id: string) {
    return this._prisma.inspiration.updateMany({
      where: { id, organizationId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  }

  restore(organizationId: string, id: string) {
    return this._prisma.inspiration.updateMany({
      where: { id, organizationId, deletedAt: { not: null } },
      data: { deletedAt: null },
    });
  }
}
