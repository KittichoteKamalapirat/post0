import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  PrismaRepository,
  PrismaTransaction,
} from '@post0/nestjs-libraries/database/prisma/prisma.service';
import {
  SeoAuditFinding,
  SeoAuditReport,
  SeoAuditStatus,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { SeoAuditPageFacts } from './seo.audit.page';

const AUDIT_FIELDS = {
  id: true,
  domain: true,
  status: true,
  maxPages: true,
  pagesRead: true,
  score: true,
  error: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.SeoSiteAuditSelect;

@Injectable()
export class SeoAuditRepository {
  constructor(
    private _audit: PrismaRepository<'seoSiteAudit'>,
    private _page: PrismaRepository<'seoSiteAuditPage'>,
    private _tx: PrismaTransaction
  ) {}

  getAudits(org: string) {
    return this._audit.model.seoSiteAudit.findMany({
      where: { organizationId: org },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: AUDIT_FIELDS,
    });
  }

  getAudit(org: string, id: string) {
    return this._audit.model.seoSiteAudit.findFirst({
      where: { id, organizationId: org },
      select: { ...AUDIT_FIELDS, report: true },
    });
  }

  getRunningAudits(org: string) {
    return this._audit.model.seoSiteAudit.findMany({
      where: { organizationId: org, status: 'running' },
      select: AUDIT_FIELDS,
    });
  }

  // the ones that count against the day
  countAuditsSince(org: string, since: Date) {
    return this._audit.model.seoSiteAudit.count({
      where: { organizationId: org, createdAt: { gte: since }, cutOff: false },
    });
  }

  createAudit(org: string, domain: string, maxPages: number) {
    return this._audit.model.seoSiteAudit.create({
      data: { organizationId: org, domain, maxPages },
      select: AUDIT_FIELDS,
    });
  }

  deleteAudit(org: string, id: string) {
    return this._audit.model.seoSiteAudit.deleteMany({
      where: { id, organizationId: org },
    });
  }

  async deleteOldAudits(org: string, keep: number) {
    const old = await this._audit.model.seoSiteAudit.findMany({
      where: { organizationId: org },
      orderBy: { createdAt: 'desc' },
      skip: keep,
      select: { id: true },
    });
    // their pages go with them
    await this._audit.model.seoSiteAudit.deleteMany({
      where: { organizationId: org, id: { in: old.map((p) => p.id) } },
    });
  }

  // only a running audit can end, so an ending never overwrites another
  endAudit(
    org: string,
    id: string,
    data: { status: SeoAuditStatus; error?: string; cutOff?: boolean }
  ) {
    return this._audit.model.seoSiteAudit.updateMany({
      where: { id, organizationId: org, status: 'running' },
      data: { ...data, finishedAt: new Date() },
    });
  }

  getCrawled(org: string, id: string) {
    return this._page.model.seoSiteAuditPage.findMany({
      where: { auditId: id, audit: { organizationId: org } },
      orderBy: { position: 'asc' },
      select: { url: true, facts: true },
    });
  }

  // false: the audit was stopped or closed, and nothing was kept
  addPage(
    org: string,
    id: string,
    page: { url: string; position: number; facts: SeoAuditPageFacts }
  ) {
    return this._tx.model.$transaction(async (tx) => {
      // taking the audit row first makes two tries of one run wait in turn
      const { count } = await tx.seoSiteAudit.updateMany({
        where: { id, organizationId: org, status: 'running' },
        data: { updatedAt: new Date() },
      });
      if (!count) {
        return false;
      }
      const added = await tx.seoSiteAuditPage.createMany({
        data: [{ auditId: id, ...page, facts: page.facts }],
        skipDuplicates: true,
      });
      if (added.count && !page.facts.alias) {
        await tx.seoSiteAudit.updateMany({
          where: { id, organizationId: org },
          data: { pagesRead: { increment: 1 } },
        });
      }
      return true;
    });
  }

  // `aliases` are addresses that only led to a page already read
  finishAudit(
    org: string,
    id: string,
    result: {
      score: number | null;
      report: SeoAuditReport;
      findings: Map<string, SeoAuditFinding[]>;
      aliases: string[];
    }
  ) {
    return this._tx.model.$transaction(
      async (tx) => {
        const { count } = await tx.seoSiteAudit.updateMany({
          where: { id, organizationId: org, status: 'running' },
          data: {
            status: 'done',
            score: result.score,
            report: result.report,
            finishedAt: new Date(),
          },
        });
        if (!count) {
          return;
        }
        await tx.seoSiteAuditPage.deleteMany({
          where: { auditId: id, url: { in: result.aliases } },
        });
        for (const [url, findings] of result.findings) {
          if (findings.length) {
            await tx.seoSiteAuditPage.updateMany({
              where: { auditId: id, url },
              data: { findings },
            });
          }
        }
      },
      { timeout: 60_000 }
    );
  }

  getPages(org: string, id: string, skip: number, take: number) {
    return this._page.model.seoSiteAuditPage.findMany({
      where: { auditId: id, audit: { organizationId: org } },
      orderBy: { position: 'asc' },
      skip,
      take,
      select: { url: true, facts: true, findings: true },
    });
  }
}
