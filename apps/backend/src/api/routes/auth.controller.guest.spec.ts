import { AuthController } from './auth.controller';

describe('Post0 guest onboarding routes', () => {
  beforeEach(() => {
    process.env.FRONTEND_URL = 'https://post0.ai';
    delete process.env.NOT_SECURED;
  });

  const makeResponse = () => {
    const response = {
      cookie: jest.fn(),
      header: jest.fn(),
      status: jest.fn(),
      json: jest.fn(),
    };
    response.status.mockReturnValue(response);
    return response;
  };

  it('creates a guest session and sets a host-only auth cookie', async () => {
    const auth = {
      getPost0GuestFromCookie: jest.fn().mockResolvedValue(undefined),
      hasAccountSession: jest.fn().mockResolvedValue(false),
      createPost0Guest: jest.fn().mockResolvedValue({ jwt: 'guest-session' }),
    };
    const response = makeResponse();
    const controller = new AuthController(auth as any, {} as any, {} as any);

    await controller.guest({ cookies: {} } as any, response as any, '127.0.0.1', 'Post0 iOS');

    expect(auth.createPost0Guest).toHaveBeenCalledTimes(1);
    expect(response.cookie).toHaveBeenCalledWith('auth', 'guest-session', expect.objectContaining({
      secure: true, httpOnly: true, sameSite: 'none',
    }));
    // host-only, so dev.post0.ai never receives the production session
    expect(response.cookie.mock.calls[0][2]).not.toHaveProperty('domain');
    expect(response.status).toHaveBeenCalledWith(201);
    expect(response.json).toHaveBeenCalledWith({ guest: true });
  });

  it('reuses an existing guest session without creating another workspace', async () => {
    const auth = {
      getPost0GuestFromCookie: jest.fn().mockResolvedValue('guest-user'),
      createPost0Guest: jest.fn(),
    };
    const response = makeResponse();
    const controller = new AuthController(auth as any, {} as any, {} as any);

    await controller.guest({ cookies: { auth: 'guest-session' } } as any, response as any, '127.0.0.1', 'Post0 iOS');

    expect(auth.getPost0GuestFromCookie).toHaveBeenCalledWith('guest-session');
    expect(auth.createPost0Guest).not.toHaveBeenCalled();
    expect(response.cookie).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith({ guest: true });
  });

  it('never replaces a signed-in account with a new guest', async () => {
    const auth = {
      getPost0GuestFromCookie: jest.fn().mockResolvedValue(undefined),
      hasAccountSession: jest.fn().mockResolvedValue(true),
      createPost0Guest: jest.fn(),
    };
    const response = makeResponse();
    const controller = new AuthController(auth as any, {} as any, {} as any);

    await controller.guest({ cookies: { auth: 'account-session' } } as any, response as any, '127.0.0.1', 'Post0 iOS');

    expect(auth.hasAccountSession).toHaveBeenCalledWith('account-session');
    expect(auth.createPost0Guest).not.toHaveBeenCalled();
    expect(response.cookie).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(409);
  });
});
