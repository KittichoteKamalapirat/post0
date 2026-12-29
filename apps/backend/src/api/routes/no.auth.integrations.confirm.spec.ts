const mockStore = new Map<string, string>();
jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    get: async (key: string) => mockStore.get(key) ?? null,
    set: async (key: string, value: string) => mockStore.set(key, value) && 'OK',
    del: async (key: string) => mockStore.delete(key),
  },
}));
jest.mock('@post0/nestjs-libraries/integrations/integration.manager', () => ({}));
jest.mock('@post0/nestjs-libraries/database/prisma/integrations/integration.service', () => ({}));
jest.mock('@post0/nestjs-libraries/integrations/refresh.integration.service', () => ({}));
jest.mock('@post0/nestjs-libraries/database/prisma/organizations/organization.service', () => ({}));
jest.mock('@post0/nestjs-libraries/customer-io/customer-io.service', () => ({}));
jest.mock('@post0/nestjs-libraries/posthog/posthog.service', () => ({}));

import { NoAuthIntegrationsController } from './no.auth.integrations.controller';

describe('finishing a channel connection from another browser', () => {
  const env = process.env;
  const authenticate = jest.fn(async () => 'stop here');
  const controller = new (NoAuthIntegrationsController as any)(
    {
      getAllowedSocialsIntegrations: () => ['x'],
      getSocialIntegration: () => ({ name: 'X', authenticate }),
    },
    {},
    {},
    { getOrgById: async () => ({ id: 'org', name: 'Acme' }) }
  );
  const body = { state: 's1', code: 'c', timezone: '0' };

  beforeEach(() => {
    process.env = { ...env };
    delete process.env.NOT_SECURED;
    authenticate.mockClear();
    mockStore.clear();
    mockStore.set('login:s1', 'verifier');
    mockStore.set('organization:s1', 'org');
    mockStore.set('browser:s1', 'browser-a');
  });
  afterAll(() => {
    process.env = env;
  });

  const connect = (cookies: Record<string, string>, confirmed?: boolean) =>
    controller.connectSocialMedia('x', { ...body, confirmed }, { cookies });

  it('asks first, and keeps the state for the confirmed request', async () => {
    await expect(connect({ connect: 'browser-b' })).rejects.toMatchObject({
      status: 428,
      response: { confirm: { platform: 'X', workspace: 'Acme' } },
    });
    await expect(connect({})).rejects.toMatchObject({ status: 428 });
    expect(authenticate).not.toHaveBeenCalled();
    expect(mockStore.get('login:s1')).toBe('verifier');
  });

  it('asks when the start left no browser at all (public API, older app)', async () => {
    mockStore.delete('browser:s1');
    await expect(connect({ connect: 'browser-a' })).rejects.toMatchObject({ status: 428 });
  });

  it.each([
    ['the browser that started it', { connect: 'browser-a' }, undefined],
    ['another browser after the visitor agreed', {}, true],
  ])('goes on for %s', async (_name, cookies, confirmed) => {
    await connect(cookies, confirmed).catch(() => undefined);
    expect(authenticate).toHaveBeenCalledTimes(1);
  });
});
