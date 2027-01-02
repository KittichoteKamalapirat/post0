import { Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import {
  PrismaRepository,
  PrismaTransaction,
} from '@post0/nestjs-libraries/database/prisma/prisma.service';
import { heldTo } from '@post0/nestjs-libraries/database/prisma/seo/seo.repository';

dayjs.extend(utc);

@Injectable()
export class SeoStrengthRepository {
  constructor(
    private _site: PrismaRepository<'seoStrengthSite'>,
    private _reading: PrismaRepository<'seoStrengthReading'>,
    private _transaction: PrismaTransaction
  ) {}

  // the watched websites, in the order they were added
  getSites(org: string) {
    return this._site.model.seoStrengthSite.findMany({
      where: { organizationId: org },
      orderBy: { createdAt: 'asc' },
      select: { domain: true, checkedAt: true },
    });
  }

  getReadings(org: string, since: Date) {
    return this._reading.model.seoStrengthReading.findMany({
      where: { organizationId: org, day: { gte: since } },
      orderBy: { day: 'asc' },
      select: { domain: true, day: true, rating: true },
    });
  }

  addSite(org: string, domain: string) {
    const key = { organizationId: org, domain };
    return this._site.model.seoStrengthSite.upsert({
      where: { organizationId_domain: key },
      create: key,
      update: {},
      select: { id: true },
    });
  }

  // its history goes with it, so that adding it again starts clean
  removeSite(org: string, domain: string) {
    return this._transaction.model.$transaction(async (tx) => {
      const where = { organizationId: org, domain };
      // the website first: a rating being saved holds its row until it is in
      const removed = await tx.seoStrengthSite.deleteMany({ where });
      await tx.seoStrengthReading.deleteMany({ where });
      return removed;
    });
  }

  // watched websites, of any workspace, with no answer since `before`
  getDueSites(before: Date, take: number, orgs?: string[]) {
    return this._site.model.seoStrengthSite.findMany({
      where: {
        ...heldTo(orgs),
        organization: { deletedAt: null },
        OR: [{ checkedAt: null }, { checkedAt: { lt: before } }],
      },
      orderBy: { createdAt: 'asc' },
      select: { organizationId: true, domain: true },
      take,
    });
  }

  // What the provider answered about a website, null when it had no number.
  // Nothing is kept for one that is no longer watched
  saveReading(org: string, domain: string, rating: number | null, at: Date) {
    return this._transaction.model.$transaction(async (tx) => {
      const { count } = await tx.seoStrengthSite.updateMany({
        where: { organizationId: org, domain },
        data: { checkedAt: at },
      });
      if (!count || rating === null) {
        return;
      }

      const key = {
        organizationId: org,
        domain,
        day: dayjs.utc(at).startOf('day').toDate(),
      };
      await tx.seoStrengthReading.upsert({
        where: { organizationId_domain_day: key },
        create: { ...key, rating, readAt: at },
        update: { rating, readAt: at },
      });
    });
  }
}
