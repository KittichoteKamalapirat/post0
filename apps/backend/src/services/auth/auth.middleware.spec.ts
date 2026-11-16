jest.mock('@gitroom/nestjs-libraries/database/prisma/organizations/organization.service', () => ({}));
jest.mock('@gitroom/nestjs-libraries/database/prisma/users/users.service', () => ({}));
jest.mock('@gitroom/nestjs-libraries/chat/mastra.service', () => ({}));
jest.mock('@gitroom/nestjs-libraries/sentry/initialize.sentry', () => ({}));

import { clearSessionCookies, removeAuth } from './auth.middleware';

describe('session cookie clearing', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = { ...env, FRONTEND_URL: 'https://dev.post0.ai' };
    delete process.env.NOT_SECURED;
  });
  afterAll(() => {
    process.env = env;
  });

  const makeResponse = () => ({ cookie: jest.fn(), header: jest.fn() });
  const clearedScopes = (response: ReturnType<typeof makeResponse>) =>
    response.cookie.mock.calls.map(([name, value, options]) => {
      expect(value).toBe('');
      expect(options.expires).toEqual(new Date(0));
      return [name, options.domain];
    });

  it('expires the host-only cookie and the legacy parent-domain cookie', () => {
    const response = makeResponse();

    clearSessionCookies(response as any);

    expect(clearedScopes(response)).toEqual([
      ['auth', undefined],
      ['auth', '.post0.ai'],
      ['showorg', undefined],
      ['showorg', '.post0.ai'],
      ['impersonate', undefined],
      ['impersonate', '.post0.ai'],
    ]);
  });

  it('removeAuth clears both auth scopes and signals logout', () => {
    const response = makeResponse();

    removeAuth(response as any);

    expect(clearedScopes(response)).toEqual([
      ['auth', undefined],
      ['auth', '.post0.ai'],
    ]);
    expect(response.header).toHaveBeenCalledWith('logout', 'true');
  });
});
