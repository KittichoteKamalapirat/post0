jest.mock('@post0/nestjs-libraries/database/prisma/organizations/organization.service', () => ({}));
jest.mock('@post0/nestjs-libraries/database/prisma/users/users.service', () => ({}));
jest.mock('@post0/nestjs-libraries/chat/mastra.service', () => ({}));
jest.mock('@post0/nestjs-libraries/sentry/initialize.sentry', () => ({
  setSentryUserContext: jest.fn(),
}));

import {
  AuthMiddleware,
  clearSessionCookies,
  isTrustedSessionRequest,
  removeAuth,
} from './auth.middleware';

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

describe('session requests', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = { ...env, FRONTEND_URL: 'https://post0.ai/' };
    delete process.env.MAIN_URL;
  });
  afterAll(() => {
    process.env = env;
  });

  const request = (method: string, headers: Record<string, string> = {}) =>
    ({ method, headers } as any);

  it.each([
    ['a read from anywhere', request('GET', { origin: 'https://evil.example' }), true],
    ['a write from our own page', request('POST', { origin: 'https://post0.ai' }), true],
    ['a same-origin write', request('POST', { 'sec-fetch-site': 'same-origin', origin: 'https://other.example' }), true],
    ['a write with the auth header', request('POST', { auth: 'jwt', origin: 'capacitor://localhost' }), true],
    ['a write from a client that is not a browser', request('POST'), true],
    ['a write from another site', request('POST', { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }), false],
    ['a form post from another site', request('POST', { origin: 'null', 'sec-fetch-site': 'cross-site' }), false],
    ['a cross-site write without an origin', request('DELETE', { 'sec-fetch-site': 'cross-site' }), false],
    ['a write from a sibling subdomain', request('PUT', { origin: 'https://dev.post0.ai', 'sec-fetch-site': 'same-site' }), false],
  ])('%s', (_name, req, allowed) => {
    expect(isTrustedSessionRequest(req)).toBe(allowed);
  });

  it('trusts the launch site for a write to itself only', () => {
    process.env.POST0_LAUNCHPAD_URL = 'https://launch.test';
    const origin = 'https://launch.test';
    expect(
      isTrustedSessionRequest(request('POST', { origin, host: 'launch.test' }))
    ).toBe(true);
    expect(
      isTrustedSessionRequest(request('POST', { origin, host: 'post0.ai' }))
    ).toBe(false);
    delete process.env.POST0_LAUNCHPAD_URL;
  });

  const middleware = (user: unknown) =>
    new AuthMiddleware(
      { getOrgsByUserId: jest.fn().mockResolvedValue([{ id: 'org', apiKey: 'k', users: [{ disabled: false }] }]) } as any,
      { getUserById: jest.fn().mockResolvedValue(user) } as any
    );
  const sign = (payload: object) =>
    require('jsonwebtoken').sign(payload, process.env.JWT_SECRET);

  it('refuses a cross-site write before it looks at the session', async () => {
    process.env.JWT_SECRET = 'test-secret';
    const next = jest.fn();
    await expect(
      middleware({ id: 'u', activated: true }).use(
        { method: 'POST', headers: { origin: 'https://evil.example' }, cookies: { auth: sign({ id: 'u', email: 'a@b.c' }) } } as any,
        {} as any,
        next
      )
    ).rejects.toMatchObject({ status: 403, message: 'Forbidden' });
    expect(next).not.toHaveBeenCalled();
  });

  it('opens a session for a login token, not for a password reset token', async () => {
    process.env.JWT_SECRET = 'test-secret';
    const next = jest.fn();
    const call = (token: string) =>
      middleware({ id: 'u', activated: true, email: 'a@b.c' }).use(
        { method: 'GET', headers: {}, cookies: { auth: token } } as any,
        {} as any,
        next
      );

    await expect(call(sign({ id: 'u', expires: '2099-01-01 00:00:00' }))).rejects.toBeTruthy();
    expect(next).not.toHaveBeenCalled();

    await call(sign({ id: 'u', email: 'a@b.c', activated: true }));
    expect(next).toHaveBeenCalledTimes(1);
  });
});

describe('sessions after a password reset', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = { ...env, JWT_SECRET: 'test-secret' };
  });
  afterAll(() => {
    process.env = env;
  });

  it('refuses a session that was signed before the reset', async () => {
    const jwt = require('jsonwebtoken');
    const now = Math.floor(Date.now() / 1000);
    const use = (iat: number, next: jest.Mock) =>
      new AuthMiddleware(
        { getOrgsByUserId: jest.fn().mockResolvedValue([{ id: 'org', apiKey: 'k', users: [{ disabled: false }] }]) } as any,
        { getUserById: jest.fn().mockResolvedValue({ id: 'u', activated: true, sessionsValidAfter: new Date((now - 60) * 1000) }) } as any
      ).use(
        { method: 'GET', headers: {}, cookies: { auth: jwt.sign({ id: 'u', email: 'a@b.c', activated: true, iat }, process.env.JWT_SECRET) } } as any,
        {} as any,
        next
      );

    const oldNext = jest.fn();
    await expect(use(now - 3600, oldNext)).rejects.toBeTruthy();
    expect(oldNext).not.toHaveBeenCalled();

    const newNext = jest.fn();
    await use(now, newNext);
    expect(newNext).toHaveBeenCalledTimes(1);
  });
});
