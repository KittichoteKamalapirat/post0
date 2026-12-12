import { AuthController } from './auth.controller';

describe('AuthController native authentication', () => {
  it('returns the normal login response and session cookie', async () => {
    process.env.FRONTEND_URL = 'https://post0.ai';
    delete process.env.NOT_SECURED;
    const routeNativeAuth = jest.fn().mockResolvedValue({ jwt: 'app-session' });
    const controller = new AuthController(
      { routeNativeAuth, getPost0GuestFromCookie: jest.fn().mockResolvedValue(undefined) } as any,
      {} as any,
      {} as any
    );
    const response = {
      cookie: jest.fn(),
      header: jest.fn(),
      status: jest.fn(),
      json: jest.fn(),
      send: jest.fn(),
    };
    response.status.mockReturnValue(response);

    await controller.native(
      { cookies: {} } as any,
      { provider: 'GOOGLE', identityToken: 'provider-jwt' },
      response as any,
      '127.0.0.1',
      'Post0 iOS'
    );

    expect(routeNativeAuth).toHaveBeenCalledWith(
      { provider: 'GOOGLE', identityToken: 'provider-jwt' },
      '127.0.0.1',
      'Post0 iOS',
      undefined
    );
    expect(response.cookie).toHaveBeenCalledWith(
      'auth',
      'app-session',
      expect.objectContaining({
        secure: true,
        httpOnly: true,
        sameSite: 'none',
      })
    );
    expect(response.cookie.mock.calls[0][2]).not.toHaveProperty('domain');
    expect(response.header).toHaveBeenCalledWith('reload', 'true');
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith({ login: true });
  });

  it('does not expose verifier errors or identity tokens', async () => {
    process.env.FRONTEND_URL = 'https://post0.ai';
    const controller = new AuthController(
      {
        routeNativeAuth: jest
          .fn()
          .mockRejectedValue(
            new Error('token signed-google-jwt failed verification')
          ),
        getPost0GuestFromCookie: jest.fn().mockResolvedValue(undefined),
      } as any,
      {} as any,
      {} as any
    );
    const response = {
      cookie: jest.fn(),
      header: jest.fn(),
      status: jest.fn(),
      json: jest.fn(),
      send: jest.fn(),
    };
    response.status.mockReturnValue(response);

    await controller.native(
      { cookies: {} } as any,
      { provider: 'GOOGLE', identityToken: 'signed-google-jwt' },
      response as any,
      '127.0.0.1',
      'Post0 iOS'
    );

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.send).toHaveBeenCalledWith('Invalid native authentication');
  });
});
