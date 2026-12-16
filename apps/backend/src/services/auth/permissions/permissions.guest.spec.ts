import { AuthorizationActions, Sections } from './permission.exception.class';
import { PermissionsService } from './permissions.service';

jest.mock('@gitroom/nestjs-libraries/database/prisma/posts/posts.service', () => ({ PostsService: class {} }));
jest.mock('@gitroom/nestjs-libraries/database/prisma/integrations/integration.service', () => ({ IntegrationService: class {} }));

describe('channel authorization for guest onboarding', () => {
  const check = async (connected: number) => {
    const service = new PermissionsService(
      { enabled: () => false } as never,
      { getSubscriptionByOrganizationId: async (): Promise<null> => null } as never,
      {} as never,
      { getIntegrationsList: async () => Array.from({ length: connected }, () => ({ refreshNeeded: false })) } as never,
      {} as never,
      { getOrgById: async () => ({ post0Guest: true }) } as never
    );
    const ability = await service.check('guest-org', new Date(), 'USER', [
      [AuthorizationActions.Create, Sections.CHANNEL],
    ]);
    return ability.can(AuthorizationActions.Create, Sections.CHANNEL);
  };

  it.each([3, 7, 50])('starts authorization with %i channels already connected', async (count) => {
    expect(await check(count)).toBe(true);
  });
});
