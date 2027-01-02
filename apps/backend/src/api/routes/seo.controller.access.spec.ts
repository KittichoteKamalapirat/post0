jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {},
}));
jest.mock('@post0/nestjs-libraries/openai/openai.service', () => ({
  OpenaiService: class {},
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service',
  () => ({ SubscriptionService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/post0/post0-access.service',
  () => ({ Post0AccessService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/notifications/notification.service',
  () => ({ NotificationService: class {} })
);
jest.mock('@post0/nestjs-libraries/services/stripe.service', () => ({
  StripeService: class {},
}));
jest.mock('@post0/nestjs-libraries/services/payment/payment.service', () => ({
  PaymentService: class {},
}));

import { SeoController } from './seo.controller';
import { SeoAuditService } from '@post0/nestjs-libraries/database/prisma/seo/seo.audit.service';
import { SeoCreditsService } from '@post0/nestjs-libraries/database/prisma/seo/seo.credits.service';
import { SeoLookupService } from '@post0/nestjs-libraries/database/prisma/seo/seo.lookup.service';
import { SeoOverviewService } from '@post0/nestjs-libraries/database/prisma/seo/seo.overview.service';
import { SeoPlanService } from '@post0/nestjs-libraries/database/prisma/seo/seo.plan.service';
import { SeoRankTrackerService } from '@post0/nestjs-libraries/database/prisma/seo/seo.rank.tracker.service';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { SeoSiteService } from '@post0/nestjs-libraries/database/prisma/seo/seo.site.service';
import { SeoStrengthService } from '@post0/nestjs-libraries/database/prisma/seo/seo.strength.service';
import { SeoTrackerService } from '@post0/nestjs-libraries/database/prisma/seo/seo.tracker.service';
import { SeoWebsiteService } from '@post0/nestjs-libraries/database/prisma/seo/seo.website.service';

// Real services over dependencies that only fail: a route that reaches past its
// gate fails for that reason, so only the gate can answer 404
const nothing = new Proxy(
  {},
  {
    get: () => () => {
      const reached = Promise.reject(new Error('Past the gate'));
      reached.catch(() => undefined);
      return reached;
    },
  }
) as never;
const seo = new SeoService(nothing, nothing, nothing, nothing, nothing);
const controller = new SeoController(
  seo,
  new SeoLookupService(nothing, seo, nothing, nothing),
  new SeoTrackerService(
    nothing,
    seo,
    nothing,
    nothing,
    nothing,
    nothing,
    nothing
  ),
  new SeoSiteService(seo, nothing, nothing),
  new SeoRankTrackerService(nothing, seo, nothing, nothing, nothing, nothing),
  new SeoAuditService(nothing, nothing, nothing, seo, nothing),
  new SeoCreditsService(nothing, nothing),
  new SeoOverviewService(nothing, nothing, seo, nothing),
  new SeoWebsiteService(nothing, seo, nothing, nothing),
  new SeoPlanService(nothing, nothing, seo),
  new SeoStrengthService(nothing, nothing, seo, nothing)
);

type Route = Exclude<keyof SeoController, number | symbol>;

const calls: Record<Route, (org: { id: string }) => unknown> = {
  getPlan: (org) => controller.getPlan(org as never),
  markPlanDone: (org) => controller.markPlanDone(org as never, {} as never),
  undoPlanDone: (org) => controller.undoPlanDone(org as never, 'id'),
  getOverview: (org) => controller.getOverview(org as never),
  getStrength: (org) => controller.getStrength(org as never),
  watchWebsite: (org) => controller.watchWebsite(org as never, {} as never),
  unwatchWebsite: (org) =>
    controller.unwatchWebsite(org as never, {} as never),
  loadWebsite: (org) => controller.loadWebsite(org as never, {} as never),
  loadWebsiteHistory: (org) =>
    controller.loadWebsiteHistory(org as never, {} as never),
  updateWebsite: (org) => controller.updateWebsite(org as never, {} as never),
  getCreditPacks: (org) => controller.getCreditPacks(org as never),
  buyCredits: (org) =>
    controller.buyCredits(org as never, {} as never, { pack: 'seo_small' }),
  confirmCredits: (org) =>
    controller.confirmCredits(org as never, {} as never),
  getChecks: (org) => controller.getChecks(org as never),
  startCheck: (org) => controller.startCheck(org as never, {} as never),
  getCheck: (org) => controller.getCheck(org as never, 'id'),
  getTodos: (org) => controller.getTodos(org as never, 'id'),
  startTracker: (org) => controller.startTracker(org as never, {} as never),
  updateTracker: (org) =>
    controller.updateTracker(org as never, 'id', {} as never),
  stopTracker: (org) => controller.stopTracker(org as never, 'id'),
  getRankTracker: (org) => controller.getRankTracker(org as never),
  startRankTracker: (org) =>
    controller.startRankTracker(org as never, {} as never),
  updateRankTracker: (org) =>
    controller.updateRankTracker(org as never, 'id', {} as never),
  updateRankKeywords: (org) =>
    controller.updateRankKeywords(org as never, 'id', {} as never),
  stopRankTracker: (org) => controller.stopRankTracker(org as never, 'id'),
  suggestQuestions: (org) =>
    controller.suggestQuestions(org as never, {} as never),
  getLookups: (org) => controller.getLookups(org as never, {} as never),
  getLookup: (org) => controller.getLookup(org as never, 'id'),
  searchKeywords: (org) =>
    controller.searchKeywords(org as never, {} as never),
  checkRanks: (org) =>
    controller.checkRanks(org as never, { keywords: [] } as never),
  getWebsiteIcon: (org) =>
    controller.getWebsiteIcon(org as never, {} as never),
  setup: (org) => controller.setup(org as never, {} as never),
  checkSite: (org) => controller.checkSite(org as never, {} as never),
  getAudits: (org) => controller.getAudits(org as never),
  startAudit: (org) => controller.startAudit(org as never, {} as never),
  getAudit: (org) => controller.getAudit(org as never, 'id', {} as never),
  cancelAudit: (org) => controller.cancelAudit(org as never, 'id'),
};
const routes = Object.keys(calls) as Route[];

// the status a route refuses with, undefined when it failed past the gate
const answer = async (route: Route, id: string) => {
  try {
    await calls[route]({ id });
    return 200;
  } catch (err) {
    return (err as { status?: number }).status;
  }
};

const env = { ...process.env };

describe('SEO routes and the list of workspaces', () => {
  beforeEach(() => {
    process.env.POST0_SEO_ENABLED = 'true';
    process.env.POST0_SEO_PACKS_ENABLED = 'true';
    process.env.POST0_SEO_ORGS = 'ours';
  });

  afterAll(() => {
    process.env = env;
  });

  it('covers every route of the controller', () => {
    expect([...routes].sort()).toEqual(
      Object.getOwnPropertyNames(SeoController.prototype)
        .filter((name) => name !== 'constructor')
        .sort()
    );
  });

  it.each(routes)(
    '%s answers a workspace not on the list as when SEO is off',
    async (route) => {
      expect(await answer(route, 'theirs')).toBe(404);

      delete process.env.POST0_SEO_ORGS;
      process.env.POST0_SEO_ENABLED = 'false';
      expect(await answer(route, 'theirs')).toBe(404);
    }
  );

  it.each(routes)('%s lets a listed workspace past', async (route) => {
    expect(await answer(route, 'ours')).not.toBe(404);
  });

  it.each([
    ['', ['ours', 'theirs']],
    [' , ', ['ours', 'theirs']],
    ['""', ['ours', 'theirs']],
    ['garbage', ['ours', 'theirs']],
    [' theirs , ours ', ['nobody']],
  ])(
    'the list %p answers %j as when SEO is off, on every route',
    async (list, refused) => {
      process.env.POST0_SEO_ORGS = list;

      for (const route of routes) {
        for (const id of refused) {
          expect([route, await answer(route, id)]).toEqual([route, 404]);
        }
      }
    }
  );

  it.each(routes)(
    '%s lets every workspace past with no list',
    async (route) => {
      delete process.env.POST0_SEO_ORGS;

      expect(await answer(route, 'theirs')).not.toBe(404);
    }
  );
});
