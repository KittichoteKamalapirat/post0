import {
  PrismaRepository,
  PrismaTransaction,
} from '@post0/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { SeoLookupKind } from '@post0/nestjs-libraries/dtos/seo/seo.dto';

@Injectable()
export class SeoRepository {
  constructor(
    private _seoCheck: PrismaRepository<'seoCheck'>,
    private _seoAnswer: PrismaRepository<'seoAnswer'>,
    private _seoLookup: PrismaRepository<'seoLookup'>,
    private _transaction: PrismaTransaction
  ) {}

  createCheck(
    org: string,
    data: {
      brand: string;
      domain: string;
      competitors: string;
      credits: number;
    },
    answers: { question: string; engine: string }[]
  ) {
    const now = Date.now();
    return this._seoCheck.model.seoCheck.create({
      data: {
        organizationId: org,
        ...data,
        answers: {
          // rows written together would share a timestamp, a millisecond apart
          // they keep the customer's order
          create: answers.map((answer, index) => ({
            ...answer,
            createdAt: new Date(now + index),
          })),
        },
      },
      select: {
        id: true,
        answers: {
          select: { id: true, question: true, engine: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  getChecks(org: string) {
    return this._seoCheck.model.seoCheck.findMany({
      where: {
        organizationId: org,
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        brand: true,
        domain: true,
        status: true,
        credits: true,
        createdAt: true,
        answers: { select: { status: true, brands: true } },
      },
      take: 20,
    });
  }

  getCheck(org: string, id: string) {
    return this._seoCheck.model.seoCheck.findFirst({
      where: {
        id,
        organizationId: org,
      },
      select: {
        id: true,
        brand: true,
        domain: true,
        competitors: true,
        status: true,
        credits: true,
        error: true,
        createdAt: true,
        answers: {
          select: {
            id: true,
            question: true,
            engine: true,
            status: true,
            answer: true,
            citations: true,
            brands: true,
            others: true,
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  getRunningChecks(org: string) {
    return this._seoCheck.model.seoCheck.findMany({
      where: {
        organizationId: org,
        status: 'running',
      },
      select: {
        id: true,
        brand: true,
        domain: true,
        competitors: true,
        createdAt: true,
      },
    });
  }

  getPendingAnswers(org: string, checkId: string) {
    return this._seoAnswer.model.seoAnswer.findMany({
      where: {
        checkId,
        status: 'pending',
        check: { organizationId: org },
      },
      select: {
        id: true,
        engine: true,
        taskId: true,
        createdAt: true,
      },
    });
  }

  getAnswerStatuses(org: string, checkId: string) {
    return this._seoAnswer.model.seoAnswer.findMany({
      where: {
        checkId,
        check: { organizationId: org },
      },
      select: {
        status: true,
      },
    });
  }

  // only an answer still waiting changes, so a second reader can't overwrite it
  updatePendingAnswer(
    org: string,
    id: string,
    data: {
      status?: 'answered' | 'no_answer' | 'failed';
      taskId?: string;
      cost?: number;
      answer?: string;
      citations?: string;
      brands?: string;
    }
  ) {
    return this._seoAnswer.model.seoAnswer.updateMany({
      where: {
        id,
        status: 'pending',
        check: { organizationId: org },
      },
      data,
    });
  }

  // written once, after the answer it belongs to is saved
  saveOtherBrands(org: string, id: string, others: string) {
    return this._seoAnswer.model.seoAnswer.updateMany({
      where: {
        id,
        status: 'answered',
        others: null,
        check: { organizationId: org },
      },
      data: { others },
    });
  }

  // Only the caller that moves a row off "running" ends it, and its charge
  // becomes what was delivered in the same step, so it can't be lost or settled
  // twice. credits is what the customer pays in the end
  private settle(
    org: string,
    id: string,
    credits: number,
    close: (tx: Prisma.TransactionClient) => Promise<{ count: number }>
  ) {
    return this._transaction.model.$transaction(async (tx) => {
      const { count } = await close(tx);
      if (!count) {
        return;
      }

      // the charge has the id of the row it pays for
      const charge = { where: { id, organizationId: org } };
      if (credits) {
        await tx.credits.updateMany({ ...charge, data: { credits } });
      } else {
        await tx.credits.deleteMany(charge);
      }
    });
  }

  endCheck(
    org: string,
    id: string,
    data: { credits: number } & (
      | { status: 'done' }
      | { status: 'failed'; error: string }
    )
  ) {
    return this.settle(org, id, data.credits, (tx) =>
      tx.seoCheck.updateMany({
        where: { id, organizationId: org, status: 'running' },
        data,
      })
    );
  }

  createLookup(
    org: string,
    data: { kind: SeoLookupKind; input: string; credits: number }
  ) {
    return this._seoLookup.model.seoLookup.create({
      data: { organizationId: org, ...data },
      select: { id: true },
    });
  }

  getLookups(org: string, kind: SeoLookupKind) {
    return this._seoLookup.model.seoLookup.findMany({
      where: {
        organizationId: org,
        kind,
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        kind: true,
        input: true,
        status: true,
        credits: true,
        delivered: true,
        ranked: true,
        createdAt: true,
      },
      take: 20,
    });
  }

  getLookup(org: string, id: string) {
    return this._seoLookup.model.seoLookup.findFirst({
      where: {
        id,
        organizationId: org,
      },
      select: {
        id: true,
        kind: true,
        input: true,
        status: true,
        credits: true,
        result: true,
        error: true,
        createdAt: true,
      },
    });
  }

  getRunningLookups(org: string) {
    return this._seoLookup.model.seoLookup.findMany({
      where: {
        organizationId: org,
        status: 'running',
      },
      select: {
        id: true,
        kind: true,
        createdAt: true,
      },
    });
  }

  endLookup(
    org: string,
    id: string,
    data: { credits: number; cost?: number } & (
      | { status: 'done'; result: string; delivered: number; ranked: number }
      | { status: 'failed'; error: string }
    )
  ) {
    return this.settle(org, id, data.credits, (tx) =>
      tx.seoLookup.updateMany({
        where: { id, organizationId: org, status: 'running' },
        data,
      })
    );
  }
}
