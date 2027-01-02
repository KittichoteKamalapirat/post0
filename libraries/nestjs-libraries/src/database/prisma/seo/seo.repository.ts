import {
  PrismaRepository,
  PrismaTransaction,
} from '@post0/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import dayjs from 'dayjs';
import {
  SeoChargeKind,
  SeoLookupKind,
  SeoWebsiteSearch,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import type { SeoWebsiteMonth } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';

type NewCheck = {
  brand: string;
  domain: string;
  competitors: string;
  credits: number;
};
type NewAnswer = { question: string; engine: string };

// the run of a weekly check that was due at `due`, the one after at `next`
export type SeoRun = { trackerId: string; due: Date; next: Date };
// a rank run also names the keywords it is paid for
export type SeoRankRun = SeoRun & { keywords: string[] };

// what one paid load of a website's numbers brought
export type SeoWebsiteLoad = {
  domain: string;
  market: string;
  source: 'history' | 'live';
  months: SeoWebsiteMonth[];
  // for a load the customer pressed: when the weekly update, if on, runs next
  next?: Date;
  // the searches nearest page 1, when they were read
  searches?: SeoWebsiteSearch[];
};

// the weekly update of a website that was due at `due`, the one after at `next`
export type SeoWebsiteRun = {
  domain: string;
  market: string;
  due: Date;
  next: Date;
};

// how many months of a website's numbers are read
const MONTHS_SHOWN = 24;

// gone once the run is claimed, or the tracker paused or stopped
const waiting = (id: string, due: Date) => ({
  id,
  nextRunAt: due,
  pausedReason: null as string | null,
  deletedAt: null as Date | null,
});

// trackers the sweep may still act on, of any workspace
const live = {
  deletedAt: null as Date | null,
  organization: { deletedAt: null as Date | null },
};

// a sweep that SEO holds to a list of workspaces reads only theirs
export const heldTo = (orgs?: string[]) =>
  orgs ? { organizationId: { in: orgs } } : {};

const sweptSelect = {
  id: true,
  organizationId: true,
  brand: true,
  domain: true,
  competitors: true,
  questions: true,
  engines: true,
  nextRunAt: true,
  emailEnabled: true,
} satisfies Prisma.SeoTrackerSelect;

export type SeoSweptTracker = Prisma.SeoTrackerGetPayload<{
  select: typeof sweptSelect;
}>;

const rankSweptSelect = {
  id: true,
  organizationId: true,
  domain: true,
  market: true,
  keywords: true,
  nextRunAt: true,
  emailEnabled: true,
} satisfies Prisma.SeoRankTrackerSelect;

export type SeoSweptRankTracker = Prisma.SeoRankTrackerGetPayload<{
  select: typeof rankSweptSelect;
}>;

// a weekly AI check, with its runs that still owe their email
type AiCheckState = {
  emailEnabled: boolean;
  pausedReason: string | null;
  nextRunAt: Date;
  checks: { createdAt: Date }[];
};

// A finished rank check waits for the weekly AI email only while that email is
// about to go: its check is due within a day, or has run and not told yet. Never
// for more than two days, so a check that keeps failing to start holds nothing
export const waitsForAiEmail = (
  rank: { createdAt: Date; emailEnabled: boolean },
  aiChecks: AiCheckState[]
) =>
  rank.emailEnabled &&
  dayjs().diff(rank.createdAt, 'hour') < 48 &&
  aiChecks.some(
    (ai) =>
      ai.emailEnabled &&
      !ai.pausedReason &&
      (dayjs(ai.nextRunAt).isBefore(dayjs().add(24, 'hour')) ||
        ai.checks.some((run) => dayjs().diff(run.createdAt, 'hour') < 24))
  );

@Injectable()
export class SeoRepository {
  constructor(
    private _seoCheck: PrismaRepository<'seoCheck'>,
    private _seoAnswer: PrismaRepository<'seoAnswer'>,
    private _seoLookup: PrismaRepository<'seoLookup'>,
    private _seoTracker: PrismaRepository<'seoTracker'>,
    private _seoRankTracker: PrismaRepository<'seoRankTracker'>,
    private _transaction: PrismaTransaction,
    private _seoWebsite: PrismaRepository<'seoWebsite'>,
    private _seoSiteSnapshot: PrismaRepository<'seoSiteSnapshot'>,
    private _seoPlanDone: PrismaRepository<'seoPlanDone'>
  ) {}

  createCheck(
    org: string,
    data: NewCheck & { trackerId?: string; reportDue?: boolean },
    answers: NewAnswer[],
    db: Pick<Prisma.TransactionClient, 'seoCheck'> = this._seoCheck.model
  ) {
    const now = Date.now();
    return db.seoCheck.create({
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

  // The claim of a weekly run and its check are one write, so a run cut off
  // here is either still due or has its check. Nothing comes back to a caller
  // that lost the claim
  createRunCheck(
    org: string,
    { trackerId, due, next }: SeoRun,
    data: NewCheck,
    answers: NewAnswer[]
  ) {
    return this._transaction.model.$transaction(async (tx) => {
      const { count } = await tx.seoTracker.updateMany({
        where: { ...waiting(trackerId, due), organizationId: org },
        data: { nextRunAt: next },
      });
      return count
        ? this.createCheck(
            org,
            { ...data, trackerId, reportDue: true },
            answers,
            tx
          )
        : undefined;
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

  // the to-do list of a check, and whether it may still be asked for
  getTodoState(org: string, id: string) {
    return this._seoCheck.model.seoCheck.findFirst({
      where: {
        id,
        organizationId: org,
      },
      select: {
        status: true,
        todos: true,
        todoTries: true,
      },
    });
  }

  // counted before the model is asked, so a call cut off counts too
  claimTodoTry(org: string, id: string, max: number) {
    return this._seoCheck.model.seoCheck.updateMany({
      where: {
        id,
        organizationId: org,
        status: 'done',
        todos: null,
        todoTries: { lt: max },
      },
      data: { todoTries: { increment: 1 } },
    });
  }

  saveTodos(org: string, id: string, todos: string) {
    return this._seoCheck.model.seoCheck.updateMany({
      where: { id, organizationId: org, todos: null },
      data: { todos },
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

  // weekly runs of every workspace that have no reader to fetch their answers
  getRunningTrackerChecks(take: number, orgs?: string[]) {
    return this._seoCheck.model.seoCheck.findMany({
      where: {
        ...heldTo(orgs),
        status: 'running',
        trackerId: { not: null },
        organization: { deletedAt: null },
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        organizationId: true,
        brand: true,
        domain: true,
        competitors: true,
      },
      take,
    });
  }

  // ended weekly runs of every workspace that nobody was told about yet, one
  // older than a week is old news
  getRunsToReport(take: number, orgs?: string[]) {
    return this._seoCheck.model.seoCheck.findMany({
      where: {
        ...heldTo(orgs),
        reportDue: true,
        status: { in: ['done', 'failed'] },
        createdAt: { gte: dayjs().subtract(7, 'day').toDate() },
        organization: { deletedAt: null },
        tracker: { deletedAt: null },
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        organizationId: true,
        trackerId: true,
        createdAt: true,
      },
      take,
    });
  }

  claimRunReport(org: string, id: string) {
    return this._seoCheck.model.seoCheck.updateMany({
      where: { id, organizationId: org, reportDue: true },
      data: { reportDue: false },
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

  // the weekly check of a workspace, with its last 12 ended runs, a failed one
  // included so that its week shows
  getTracker(org: string) {
    return this._seoTracker.model.seoTracker.findFirst({
      where: {
        organizationId: org,
        deletedAt: null,
      },
      select: {
        id: true,
        brand: true,
        domain: true,
        questions: true,
        engines: true,
        nextRunAt: true,
        pausedReason: true,
        emailEnabled: true,
        checks: {
          where: { status: { in: ['done', 'failed'] } },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            status: true,
            createdAt: true,
            answers: {
              select: {
                question: true,
                engine: true,
                status: true,
                brands: true,
                others: true,
              },
              orderBy: { createdAt: 'asc' },
            },
          },
          take: 12,
        },
      },
    });
  }

  // updatedAt stays as it was: it says when a paused one was last looked at
  async setTrackerEmail(org: string, id: string, emailEnabled: boolean) {
    const where = { id, organizationId: org, deletedAt: null };
    const tracker = await this._seoTracker.model.seoTracker.findFirst({
      where,
      select: { updatedAt: true },
    });
    return this._seoTracker.model.seoTracker.updateMany({
      where,
      data: { emailEnabled, updatedAt: tracker?.updatedAt },
    });
  }

  // The check it is started from is its first run. The customer has seen it, so
  // it owes no report, even as a run of a weekly check they stopped
  createTracker(
    org: string,
    data: {
      brand: string;
      domain: string;
      competitors: string;
      questions: string[];
      engines: string[];
      nextRunAt: Date;
    },
    checkId: string
  ) {
    return this._transaction.model.$transaction(async (tx) => {
      await tx.seoCheck.updateMany({
        where: { id: checkId, organizationId: org },
        data: { reportDue: false },
      });
      return tx.seoTracker.create({
        data: {
          organizationId: org,
          ...data,
          checks: { connect: { id: checkId, organizationId: org } },
        },
        select: { id: true },
      });
    });
  }

  // nobody is told about the runs of a weekly check that was stopped
  stopTracker(org: string, id: string) {
    return this._transaction.model.$transaction(async (tx) => {
      await tx.seoCheck.updateMany({
        where: { trackerId: id, organizationId: org, reportDue: true },
        data: { reportDue: false },
      });
      return tx.seoTracker.updateMany({
        where: { id, organizationId: org, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    });
  }

  getDueTrackers(take: number, orgs?: string[]) {
    return this._seoTracker.model.seoTracker.findMany({
      where: {
        ...live,
        ...heldTo(orgs),
        pausedReason: null,
        nextRunAt: { lte: new Date() },
      },
      orderBy: { nextRunAt: 'asc' },
      select: sweptSelect,
      take,
    });
  }

  // A look costs a plan lookup, so one an hour. updatedAt says when the last one
  // was, and the one looked at longest ago comes first
  getPausedTrackers(take: number, orgs?: string[]) {
    return this._seoTracker.model.seoTracker.findMany({
      where: {
        ...live,
        ...heldTo(orgs),
        pausedReason: { not: null },
        updatedAt: { lte: dayjs().subtract(1, 'hour').toDate() },
      },
      orderBy: { updatedAt: 'asc' },
      select: sweptSelect,
      take,
    });
  }

  pauseTracker(org: string, id: string, due: Date) {
    return this._seoTracker.model.seoTracker.updateMany({
      where: { ...waiting(id, due), organizationId: org },
      data: { pausedReason: 'credits' },
    });
  }

  // for a paused tracker only, and writing the same reason again moves it to
  // the back of the line
  setTrackerPause(
    org: string,
    id: string,
    pausedReason: 'credits' | null
  ) {
    return this._seoTracker.model.seoTracker.updateMany({
      where: {
        id,
        organizationId: org,
        deletedAt: null,
        pausedReason: { not: null },
      },
      data: { pausedReason },
    });
  }

  createLookup(
    org: string,
    data: {
      kind: SeoChargeKind;
      input: string;
      credits: number;
      trackerId?: string;
      reportDue?: boolean;
    },
    db: Pick<Prisma.TransactionClient, 'seoLookup'> = this._seoLookup.model
  ) {
    return db.seoLookup.create({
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

  // the newest load of the website's numbers that brought them
  getLastWebsiteLoad(org: string) {
    return this._seoLookup.model.seoLookup.findFirst({
      where: { organizationId: org, kind: 'website', status: 'done' },
      orderBy: { createdAt: 'desc' },
      select: { input: true, credits: true, createdAt: true },
    });
  }

  // what the latest keyword searches brought
  getKeywordResults(org: string) {
    return this._seoLookup.model.seoLookup.findMany({
      where: { organizationId: org, kind: 'keywords', status: 'done' },
      orderBy: { createdAt: 'desc' },
      select: { input: true, result: true },
      take: 10,
    });
  }

  // the latest lookups of a kind that ended for this reason
  // the last loads of a website's numbers, to say how the newest one went
  getWebsiteLoads(org: string) {
    return this._seoLookup.model.seoLookup.findMany({
      where: { organizationId: org, kind: 'website' },
      orderBy: { createdAt: 'desc' },
      select: { input: true, status: true, error: true, createdAt: true },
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

  // weekly rank tracking of a workspace, with its last 12 ended checks
  getRankTracker(org: string) {
    return this._seoRankTracker.model.seoRankTracker.findFirst({
      where: {
        organizationId: org,
        deletedAt: null,
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        domain: true,
        market: true,
        keywords: true,
        nextRunAt: true,
        pausedReason: true,
        emailEnabled: true,
        lookups: {
          where: { organizationId: org, status: { in: ['done', 'failed'] } },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            status: true,
            createdAt: true,
            input: true,
            result: true,
          },
          take: 12,
        },
      },
    });
  }

  // nobody is told about the runs of tracking that was stopped
  private async endRankTrackers(
    tx: Prisma.TransactionClient,
    org: string,
    id?: string
  ) {
    await tx.seoLookup.updateMany({
      where: {
        organizationId: org,
        trackerId: id ?? { not: null },
        reportDue: true,
      },
      data: { reportDue: false },
    });
    return tx.seoRankTracker.updateMany({
      where: { id, organizationId: org, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  }

  // A workspace tracks one list, so this ends what it tracked before. The check
  // it is started from is its first run, and the customer has seen it
  createRankTracker(
    org: string,
    data: {
      domain: string;
      market: string;
      keywords: string[];
      nextRunAt: Date;
    },
    lookupId: string
  ) {
    return this._transaction.model.$transaction(async (tx) => {
      await this.endRankTrackers(tx, org);
      await tx.seoLookup.updateMany({
        where: { id: lookupId, organizationId: org },
        data: { reportDue: false },
      });
      return tx.seoRankTracker.create({
        data: {
          organizationId: org,
          ...data,
          lookups: { connect: { id: lookupId, organizationId: org } },
        },
        select: { id: true },
      });
    });
  }

  // a newer check of the same site and country, so the history goes on
  retrackRankTracker(
    org: string,
    id: string,
    data: { keywords: string[]; nextRunAt: Date },
    lookupId: string
  ) {
    return this._transaction.model.$transaction(async (tx) => {
      const updated = await tx.seoRankTracker.updateMany({
        where: { id, organizationId: org, deletedAt: null },
        data: { ...data, pausedReason: null },
      });
      if (updated.count) {
        await tx.seoLookup.updateMany({
          where: { id: lookupId, organizationId: org },
          data: { trackerId: id, reportDue: false },
        });
      }
      return updated;
    });
  }

  // updatedAt stays as it was: it says when a paused one was last looked at
  async updateRankTracker(
    org: string,
    id: string,
    data: { emailEnabled?: boolean; keywords?: string[] }
  ) {
    const where = { id, organizationId: org, deletedAt: null as Date | null };
    const tracker = await this._seoRankTracker.model.seoRankTracker.findFirst({
      where,
      select: { updatedAt: true },
    });
    return this._seoRankTracker.model.seoRankTracker.updateMany({
      where,
      data: { ...data, updatedAt: tracker?.updatedAt },
    });
  }

  stopRankTracker(org: string, id: string) {
    return this._transaction.model.$transaction((tx) =>
      this.endRankTrackers(tx, org, id)
    );
  }

  // the claim of a weekly run and its check are one write, as for a weekly AI
  // check
  createRunLookup(
    org: string,
    { trackerId, due, next, keywords }: SeoRankRun,
    data: { kind: SeoChargeKind; input: string; credits: number }
  ) {
    return this._transaction.model.$transaction(async (tx) => {
      const { count } = await tx.seoRankTracker.updateMany({
        where: {
          ...waiting(trackerId, due),
          organizationId: org,
          // keywords edited since the tracker was read are not the ones to pay
          keywords: { equals: keywords },
        },
        data: { nextRunAt: next },
      });
      return count
        ? this.createLookup(org, { ...data, trackerId, reportDue: true }, tx)
        : undefined;
    });
  }

  getDueRankTrackers(take: number, orgs?: string[]) {
    return this._seoRankTracker.model.seoRankTracker.findMany({
      where: {
        ...live,
        ...heldTo(orgs),
        pausedReason: null,
        nextRunAt: { lte: new Date() },
      },
      orderBy: { nextRunAt: 'asc' },
      select: rankSweptSelect,
      take,
    });
  }

  // one look an hour, as for paused weekly AI checks
  getPausedRankTrackers(take: number, orgs?: string[]) {
    return this._seoRankTracker.model.seoRankTracker.findMany({
      where: {
        ...live,
        ...heldTo(orgs),
        pausedReason: { not: null },
        updatedAt: { lte: dayjs().subtract(1, 'hour').toDate() },
      },
      orderBy: { updatedAt: 'asc' },
      select: rankSweptSelect,
      take,
    });
  }

  pauseRankTracker(org: string, id: string, due: Date) {
    return this._seoRankTracker.model.seoRankTracker.updateMany({
      where: { ...waiting(id, due), organizationId: org },
      data: { pausedReason: 'credits' },
    });
  }

  // a due run that could not start is due again later
  postponeRankTracker(org: string, id: string, due: Date, next: Date) {
    return this._seoRankTracker.model.seoRankTracker.updateMany({
      where: { ...waiting(id, due), organizationId: org },
      data: { nextRunAt: next },
    });
  }

  setRankTrackerPause(org: string, id: string, pausedReason: 'credits' | null) {
    return this._seoRankTracker.model.seoRankTracker.updateMany({
      where: {
        id,
        organizationId: org,
        deletedAt: null,
        pausedReason: { not: null },
      },
      data: { pausedReason },
    });
  }

  // weekly rank runs of every workspace that have not ended
  getRunningRankRuns(take: number, orgs?: string[]) {
    return this._seoLookup.model.seoLookup.findMany({
      where: {
        ...heldTo(orgs),
        status: 'running',
        trackerId: { not: null },
        organization: { deletedAt: null },
      },
      orderBy: { createdAt: 'asc' },
      select: { organizationId: true },
      take,
    });
  }

  // Ended weekly rank runs of every workspace that nobody was told about yet,
  // one a tracker, and after two weeks they are old news. One that waits for the
  // weekly AI email is left for it
  async getRankRunsToReport(take: number, orgs?: string[]) {
    const owed = await this._seoLookup.model.seoLookup.findMany({
      where: {
        ...heldTo(orgs),
        reportDue: true,
        status: { in: ['done', 'failed'] },
        createdAt: { gte: dayjs().subtract(14, 'day').toDate() },
        organization: { deletedAt: null },
        // a weekly website update is due a report too, and has no tracker
        trackerId: { not: null },
        tracker: { deletedAt: null },
      },
      distinct: ['trackerId'],
      orderBy: { createdAt: 'asc' },
      select: {
        organizationId: true,
        trackerId: true,
        createdAt: true,
        tracker: { select: { emailEnabled: true } },
        organization: {
          select: {
            seoTrackers: {
              where: { deletedAt: null },
              select: {
                emailEnabled: true,
                pausedReason: true,
                nextRunAt: true,
                checks: {
                  where: { reportDue: true },
                  select: { createdAt: true },
                },
              },
            },
          },
        },
      },
    });

    return owed
      .filter(
        ({ createdAt, tracker, organization }) =>
          !waitsForAiEmail(
            { createdAt, emailEnabled: tracker!.emailEnabled },
            organization.seoTrackers
          )
      )
      .slice(0, take)
      .map(({ organizationId, trackerId }) => ({ organizationId, trackerId }));
  }

  claimRankReport(org: string, trackerId: string) {
    return this._seoLookup.model.seoLookup.updateMany({
      where: {
        trackerId,
        organizationId: org,
        reportDue: true,
        status: { in: ['done', 'failed'] },
      },
      data: { reportDue: false },
    });
  }

  // the weekly updates of a website of the last seven days that no email told of
  claimWebsiteReport(org: string) {
    return this._seoLookup.model.seoLookup.updateMany({
      where: {
        organizationId: org,
        kind: 'website',
        reportDue: true,
        status: 'done',
        createdAt: { gte: dayjs().subtract(7, 'day').toDate() },
      },
      data: { reportDue: false },
    });
  }

  // Ends a load of a website's numbers like any lookup, and keeps what it
  // brought in the same step, so a month is never paid for and lost
  endWebsiteLookup(
    org: string,
    id: string,
    data: {
      status: 'done';
      delivered: number;
      ranked: number;
      credits: number;
      cost: number;
    },
    { domain, market, source, months, next, searches }: SeoWebsiteLoad
  ) {
    return this.settle(org, id, data.credits, async (tx) => {
      const closed = await tx.seoLookup.updateMany({
        where: { id, organizationId: org, status: 'running' },
        data,
      });
      if (!closed.count) {
        return closed;
      }

      // kept by the months a later update writes over, so the history of these
      // 12 months is not sold twice
      const asked = source === 'history' ? { historyAt: new Date() } : {};
      // a load without a list leaves the one the month has
      const listed = searches && {
        searches: JSON.stringify(searches),
        searchesAt: new Date(),
      };
      for (const { month, ...numbers } of months) {
        const row = { ...numbers, ...asked, ...listed, source, lookupId: id };
        const key = { organizationId: org, domain, market, month };
        await tx.seoSiteSnapshot.upsert({
          where: { organizationId_domain_market_month: key },
          create: { ...key, ...row },
          update: row,
        });
      }
      await tx.seoWebsite.upsert({
        where: { organizationId: org },
        create: { organizationId: org, domain, market },
        update: { domain, market, skippedReason: null, skippedAt: null },
      });
      // the numbers are new, so the next paid update is a week from them
      if (next) {
        await tx.seoWebsite.updateMany({
          where: { organizationId: org, nextRunAt: { not: null } },
          data: { nextRunAt: next },
        });
      }
      return closed;
    });
  }

  getWebsite(org: string) {
    return this._seoWebsite.model.seoWebsite.findUnique({
      where: { organizationId: org },
      select: {
        domain: true,
        market: true,
        nextRunAt: true,
        skippedReason: true,
        skippedAt: true,
      },
    });
  }

  // advice of the plan marked done since a time, the latest first
  getPlanDone(org: string, since: Date) {
    return this._seoPlanDone.model.seoPlanDone.findMany({
      where: { organizationId: org, doneAt: { gte: since } },
      orderBy: { doneAt: 'desc' },
      select: {
        id: true,
        key: true,
        action: true,
        metric: true,
        value: true,
        valueAt: true,
        basis: true,
        doneAt: true,
      },
    });
  }

  // one row for each advice, marking it again moves it
  savePlanDone(
    org: string,
    key: string,
    data: {
      action: string;
      metric: string | null;
      value: number | null;
      valueAt: Date | null;
      basis: string | null;
      doneAt: Date;
    }
  ) {
    return this._seoPlanDone.model.seoPlanDone.upsert({
      where: { organizationId_key: { organizationId: org, key } },
      create: { organizationId: org, key, ...data },
      update: data,
      select: { id: true },
    });
  }

  deletePlanDone(org: string, id: string) {
    return this._seoPlanDone.model.seoPlanDone.deleteMany({
      where: { id, organizationId: org },
    });
  }

  // the last list of searches read for a website, in whichever month it is
  getSiteSearches(org: string, domain: string, market: string) {
    return this._seoSiteSnapshot.model.seoSiteSnapshot.findFirst({
      where: {
        organizationId: org,
        domain,
        market,
        searches: { not: null },
      },
      orderBy: { searchesAt: 'desc' },
      select: { searches: true, searchesAt: true },
    });
  }

  // the newest months of one website in one country, oldest first
  async getSiteSnapshots(org: string, domain: string, market: string) {
    const newest = await this._seoSiteSnapshot.model.seoSiteSnapshot.findMany({
      where: { organizationId: org, domain, market },
      orderBy: { month: 'desc' },
      select: {
        month: true,
        keywords: true,
        top3: true,
        from4To10: true,
        from11To20: true,
        from21To100: true,
        visits: true,
        historyAt: true,
        updatedAt: true,
      },
      take: MONTHS_SHOWN,
    });
    return newest.reverse();
  }

  updateWebsite(
    org: string,
    data: {
      nextRunAt?: Date | null;
      skippedReason?: null;
      skippedAt?: null;
    }
  ) {
    return this._seoWebsite.model.seoWebsite.updateMany({
      where: { organizationId: org },
      data,
    });
  }

  // a weekly update that was claimed and brought no numbers, unless the
  // workspace has moved on to another website since
  skipWebsite(
    org: string,
    { domain, market }: { domain: string; market: string },
    skippedReason: 'failed' | 'no_numbers'
  ) {
    return this._seoWebsite.model.seoWebsite.updateMany({
      where: { organizationId: org, domain, market },
      data: { skippedReason, skippedAt: new Date() },
    });
  }

  // due weekly updates, of workspaces with a weekly AI check or rank tracking
  // running
  getDueWebsites(take: number, orgs?: string[]) {
    const running = { some: { deletedAt: null, pausedReason: null } } as const;
    return this._seoWebsite.model.seoWebsite.findMany({
      where: {
        ...heldTo(orgs),
        nextRunAt: { lte: new Date() },
        organization: {
          deletedAt: null,
          OR: [{ seoTrackers: running }, { seoRankTrackers: running }],
        },
      },
      orderBy: { nextRunAt: 'asc' },
      select: {
        organizationId: true,
        domain: true,
        market: true,
        nextRunAt: true,
      },
      take,
    });
  }

  // the claim of a weekly update and its lookup are one write, as for a weekly
  // rank run
  createWebsiteRunLookup(
    org: string,
    { domain, market, due, next }: SeoWebsiteRun,
    data: { kind: SeoChargeKind; input: string; credits: number }
  ) {
    return this._transaction.model.$transaction(async (tx) => {
      const { count } = await tx.seoWebsite.updateMany({
        where: { organizationId: org, domain, market, nextRunAt: due },
        data: { nextRunAt: next, skippedReason: null, skippedAt: null },
      });
      return count
        ? this.createLookup(org, { ...data, reportDue: true }, tx)
        : undefined;
    });
  }

  // a due update that did not run is due again later
  postponeWebsiteRun(
    org: string,
    due: Date,
    next: Date,
    skippedReason?: 'credits'
  ) {
    return this._seoWebsite.model.seoWebsite.updateMany({
      where: { organizationId: org, nextRunAt: due },
      data: {
        nextRunAt: next,
        ...(skippedReason ? { skippedReason, skippedAt: new Date() } : {}),
      },
    });
  }
}
