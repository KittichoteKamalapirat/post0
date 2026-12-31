import { AuthService as AuthChecker } from '@post0/helpers/auth/auth.service';
import { AuthService } from '@post0/backend/services/auth/auth.service';
import { AuthController } from './auth.controller';

const env = process.env;
const none = {} as any;

const setup = (user: object | null = { id: 'u1', activated: true }) => {
  const service = new AuthService(
    { getUserById: jest.fn().mockResolvedValue(user) } as any,
    none,
    none,
    none,
    none,
    none,
    none,
    none
  );
  return { service, controller: new AuthController(service, none, none) };
};

const answer = () => {
  const response: any = {
    cookies: {} as Record<string, string>,
    cookie: jest.fn((name, value) => (response.cookies[name] = value)),
    clearCookie: jest.fn(),
    redirect: jest.fn(),
    status: jest.fn(() => response),
    send: jest.fn(),
  };
  return response;
};

beforeEach(() => {
  process.env = {
    ...env,
    JWT_SECRET: 'secret',
    FRONTEND_URL: 'https://post0.test',
    POST0_LAUNCHPAD_URL: 'https://launch.test',
  };
});
afterEach(() => {
  process.env = env;
  jest.useRealTimers();
});

const start = (controller: AuthController, path: string) => {
  const response = answer();
  controller.launchpadSignIn(path, response);
  const cookie = response.cookies.launchpad;
  return { cookie, state: cookie.split(':')[0], response };
};
const finish = async (
  controller: AuthController,
  pass: string,
  cookie?: string
) => {
  const response = answer();
  await controller.launchpadFinish(
    { cookies: cookie ? { launchpad: cookie } : {} } as any,
    pass,
    response
  );
  return {
    to: response.redirect.mock.calls[0][1],
    cookies: response.cookies,
  };
};

describe('signing in on the launch site', () => {
  it('comes back signed in, to the page the person was on', async () => {
    const { controller, service } = setup();
    const { cookie, state, response } = start(controller, '/new');
    expect(response.redirect).toHaveBeenCalledWith(
      302,
      `https://post0.test/launchpad/signin?state=${state}`
    );

    const pass = service.launchpadPass('u1', 'o1', state);
    const { to, cookies } = await finish(controller, pass, cookie);
    expect(to).toBe('https://launch.test/new');
    expect(cookies.showorg).toBe('o1');
    expect(AuthChecker.verifySessionJWT(cookies.auth)).toMatchObject({
      id: 'u1',
    });
    // the pass itself is not a session
    expect(AuthChecker.verifySessionJWT(pass)).toBeNull();
  });

  it('refuses a pass of another browser, a late one and a made up one', async () => {
    const { controller, service } = setup();
    const { cookie, state } = start(controller, '/');
    const pass = service.launchpadPass('u1', 'o1', state);
    const other = start(controller, '/').cookie;
    const session = AuthChecker.signJWT({ id: 'u1', state });

    for (const [given, kept] of [
      [pass, other],
      [pass, undefined],
      [session, cookie],
      ['', cookie],
    ]) {
      expect(await finish(controller, given!, kept)).toEqual({
        to: 'https://launch.test',
        cookies: {},
      });
    }
    jest.useFakeTimers({ now: Date.now() + 61_000 });
    expect((await finish(controller, pass, cookie)).cookies).toEqual({});
  });

  it('refuses an account that is gone, or signed out everywhere since', async () => {
    for (const user of [
      null,
      { id: 'u1', activated: false },
      {
        id: 'u1',
        activated: true,
        sessionsValidAfter: new Date(Date.now() + 5000),
      },
    ]) {
      const { controller, service } = setup(user);
      const { cookie, state } = start(controller, '/');
      const pass = service.launchpadPass('u1', 'o1', state);
      expect((await finish(controller, pass, cookie)).cookies).toEqual({});
    }
  });

  it('only goes back to a page of the launch site', () => {
    const { controller } = setup();
    for (const path of ['//evil.test', 'https://evil.test', '/a?b', '/\\a']) {
      expect(start(controller, path).cookie.split(':')[1]).toBe('/');
    }
  });
});
