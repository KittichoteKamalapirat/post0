jest.mock('@post0/nestjs-libraries/database/prisma/seo/seo.service', () => ({
  SeoService: class {},
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.lookup.service',
  () => ({ SeoLookupService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.tracker.service',
  () => ({ SeoTrackerService: class {} })
);
jest.mock('@post0/nestjs-libraries/database/prisma/seo/seo.site.service', () => ({
  SeoSiteService: class {},
}));
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.rank.tracker.service',
  () => ({ SeoRankTrackerService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.audit.service',
  () => ({ SeoAuditService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.credits.service',
  () => ({ SeoCreditsService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.website.service',
  () => ({ SeoWebsiteService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.overview.service',
  () => ({ SeoOverviewService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.plan.service',
  () => ({ SeoPlanService: class {} })
);
jest.mock(
  '@post0/nestjs-libraries/database/prisma/seo/seo.strength.service',
  () => ({ SeoStrengthService: class {} })
);

import { SeoController } from './seo.controller';
import { CHECK_POLICIES_KEY } from '@post0/backend/services/auth/permissions/permissions.ability';
import {
  AuthorizationActions,
  Sections,
} from '@post0/backend/services/auth/permissions/permission.exception.class';

describe('SEO routes that spend money', () => {
  const policies = (handler: keyof SeoController) =>
    Reflect.getMetadata(CHECK_POLICIES_KEY, SeoController.prototype[handler]);

  // the guard of the billing routes: who manages billing
  it.each(['getCreditPacks', 'buyCredits', 'confirmCredits'] as const)(
    'lets only who manages billing use %s',
    (handler) => {
      expect(policies(handler)).toEqual([
        [AuthorizationActions.Create, Sections.ADMIN],
      ]);
    }
  );

  it('leaves the tools to every member', () => {
    expect(policies('getChecks')).toBeUndefined();
    expect(policies('startCheck')).toBeUndefined();
    expect(policies('getOverview')).toBeUndefined();
    expect(policies('loadWebsite')).toBeUndefined();
    expect(policies('loadWebsiteHistory')).toBeUndefined();
    expect(policies('updateWebsite')).toBeUndefined();
    expect(policies('getPlan')).toBeUndefined();
    expect(policies('markPlanDone')).toBeUndefined();
    expect(policies('undoPlanDone')).toBeUndefined();
    expect(policies('getStrength')).toBeUndefined();
    expect(policies('watchWebsite')).toBeUndefined();
    expect(policies('unwatchWebsite')).toBeUndefined();
  });
});
