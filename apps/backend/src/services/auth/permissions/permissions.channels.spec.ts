import { AuthorizationActions, Sections } from './permission.exception.class';
import { PermissionsService } from './permissions.service';
import { Post0AccessService } from '@post0/nestjs-libraries/database/prisma/post0/post0-access.service';

jest.mock('@post0/nestjs-libraries/database/prisma/notifications/notification.service', () => ({ NotificationService: class {} }));
jest.mock('@post0/nestjs-libraries/database/prisma/posts/posts.service', () => ({ PostsService: class {} }));
jest.mock('@post0/nestjs-libraries/database/prisma/integrations/integration.service', () => ({ IntegrationService: class {} }));

describe('channel permissions', () => {
  const original = process.env;
  afterEach(() => { process.env = original; });

  it.each([
    [true, true, true],
    [true, false, true],
    [false, true, true],
    [false, false, false],
  ])('Post0 enabled %s, guest %s permits new channels: %s', async (enabled, guest, allowed) => {
    process.env = { ...original, POST0_ENABLED: String(enabled), STRIPE_PUBLISHABLE_KEY: 'test' };
    const service = new PermissionsService(
      { enabled: () => enabled, revenueCatPlan: async () => 'free', planTier: Post0AccessService.prototype.planTier } as never,
      { getSubscriptionByOrganizationId: async () => null } as never,
      {} as never,
      { getIntegrationsList: async () => Array.from({ length: 50 }, () => ({ refreshNeeded: false })) } as never,
      {} as never,
      { getOrgById: async () => ({ post0Guest: guest }) } as never
    );
    const ability = await service.check('org', new Date(), 'USER', [
      [AuthorizationActions.Create, Sections.CHANNEL],
      [AuthorizationActions.Create, Sections.ADMIN],
    ]);
    expect(ability.can(AuthorizationActions.Create, Sections.CHANNEL)).toBe(allowed);
    expect(ability.can(AuthorizationActions.Create, Sections.ADMIN)).toBe(false);
  });
});

describe('admin permission without billing', () => {
  const original = process.env;
  afterEach(() => { process.env = original; });

  it.each([
    ['USER', false],
    ['ADMIN', true],
    ['SUPERADMIN', true],
  ] as const)('role %s may use admin features: %s', async (role, allowed) => {
    process.env = { ...original };
    delete process.env.STRIPE_PUBLISHABLE_KEY;
    const service = new PermissionsService(
      { enabled: () => false } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { getOrgById: async () => ({ post0Guest: false }) } as never
    );
    const ability = await service.check('org', new Date(), role, [
      [AuthorizationActions.Create, Sections.ADMIN],
      [AuthorizationActions.Create, Sections.WEBHOOKS],
    ]);
    expect(ability.can(AuthorizationActions.Create, Sections.ADMIN)).toBe(allowed);
    expect(ability.can(AuthorizationActions.Create, Sections.WEBHOOKS)).toBe(true);
  });
});

describe('posting without billing', () => {
  const original = process.env;
  afterEach(() => { process.env = original; });

  it.each([true, false])('a workspace may post, guest: %s', async (guest) => {
    process.env = { ...original, POST0_ENABLED: 'true' };
    delete process.env.STRIPE_PUBLISHABLE_KEY;
    const service = new PermissionsService(
      { enabled: () => true, revenueCatPlan: async () => 'free', planTier: Post0AccessService.prototype.planTier } as never,
      { getSubscriptionByOrganizationId: async () => null, getSubscription: async () => null } as never,
      { countPostsFromDay: async () => 3 } as never,
      {} as never,
      {} as never,
      { getOrgById: async () => ({ post0Guest: guest }) } as never
    );
    const ability = await service.check('org', new Date(), 'USER', [
      [AuthorizationActions.Create, Sections.POSTS_PER_MONTH],
    ]);
    expect(ability.can(AuthorizationActions.Create, Sections.POSTS_PER_MONTH)).toBe(true);
  });
});
