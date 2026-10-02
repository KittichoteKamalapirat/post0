import { Provider } from '@prisma/client';
import { AuthService } from './auth.service';
import { NewsletterService } from '@gitroom/nestjs-libraries/newsletter/newsletter.service';

describe('AuthService native authentication', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'native-auth-test-secret';
    delete process.env.DISABLE_REGISTRATION;
    jest.restoreAllMocks();
  });

  it('reuses an existing provider user without creating an organization', async () => {
    const user = {
      id: 'user-id',
      email: 'person@example.com',
      providerName: Provider.GOOGLE,
      providerId: 'google-subject',
    };
    const users = {
      getUserByProvider: jest.fn().mockResolvedValue(user),
    };
    const organizations = {
      createOrgAndUser: jest.fn(),
      getCount: jest.fn(),
    };
    const verifier = {
      verify: jest.fn().mockResolvedValue({
        id: 'google-subject',
        email: 'person@example.com',
      }),
    };
    const service = new AuthService(
      users as any,
      organizations as any,
      {} as any,
      {} as any,
      {} as any,
      verifier as any
    );

    const result = await service.routeNativeAuth(
      { provider: 'GOOGLE', identityToken: 'identity-token' },
      '127.0.0.1',
      'Post0 iOS'
    );

    expect(result.jwt).toEqual(expect.any(String));
    expect(users.getUserByProvider).toHaveBeenCalledWith(
      'google-subject',
      Provider.GOOGLE
    );
    expect(organizations.createOrgAndUser).not.toHaveBeenCalled();
  });

  it('creates the normal organization and user from verified Apple claims', async () => {
    const createdUser = {
      id: 'new-user-id',
      email: 'relay@privaterelay.appleid.com',
      providerName: Provider.APPLE,
      providerId: 'apple-subject',
    };
    const users = {
      getUserByProvider: jest.fn().mockResolvedValue(null),
      getUserByVerifiedEmail: jest.fn().mockResolvedValue(null),
    };
    const organizations = {
      createOrgAndUser: jest.fn().mockResolvedValue({
        users: [{ user: createdUser }],
      }),
      getCount: jest.fn(),
    };
    const verifier = {
      verify: jest.fn().mockResolvedValue({
        id: 'apple-subject',
        email: 'relay@privaterelay.appleid.com',
      }),
    };
    jest.spyOn(NewsletterService, 'register').mockResolvedValue(undefined);
    const service = new AuthService(
      users as any,
      organizations as any,
      {} as any,
      {} as any,
      {} as any,
      verifier as any
    );

    const result = await service.routeNativeAuth(
      {
        provider: 'APPLE',
        identityToken: 'identity-token',
        nonce: 'raw-nonce',
      },
      '127.0.0.1',
      'Post0 iOS'
    );

    expect(result.jwt).toEqual(expect.any(String));
    expect(organizations.createOrgAndUser).toHaveBeenCalledWith(
      {
        company: 'My workspace',
        email: 'relay@privaterelay.appleid.com',
        password: '',
        provider: Provider.APPLE,
        providerId: 'apple-subject',
        datafast_visitor_id: '',
      },
      '127.0.0.1',
      'Post0 iOS'
    );
  });

  it('reuses an existing account with the same verified email', async () => {
    process.env.DISABLE_REGISTRATION = 'true';
    const existingUser = {
      id: 'existing-user-id',
      email: 'person@example.com',
      providerName: Provider.LOCAL,
      providerId: null as string | null,
    };
    const users = {
      getUserByProvider: jest.fn().mockResolvedValue(null),
      getUserByVerifiedEmail: jest.fn().mockResolvedValue(existingUser),
    };
    const organizations = {
      createOrgAndUser: jest.fn(),
      getCount: jest.fn(),
    };
    const verifier = {
      verify: jest.fn().mockResolvedValue({
        id: 'google-subject',
        email: 'PERSON@example.com',
      }),
    };
    const service = new AuthService(
      users as any,
      organizations as any,
      {} as any,
      {} as any,
      {} as any,
      verifier as any
    );

    const result = await service.routeNativeAuth(
      { provider: 'GOOGLE', identityToken: 'identity-token' },
      '127.0.0.1',
      'Post0 iOS'
    );

    expect(result.jwt).toEqual(expect.any(String));
    expect(users.getUserByVerifiedEmail).toHaveBeenCalledWith(
      'PERSON@example.com'
    );
    expect(organizations.createOrgAndUser).not.toHaveBeenCalled();
  });

  it('does not register an Apple identity that has no verified email', async () => {
    const organizations = {
      createOrgAndUser: jest.fn(),
      getCount: jest.fn(),
    };
    const service = new AuthService(
      { getUserByProvider: jest.fn().mockResolvedValue(null) } as any,
      organizations as any,
      {} as any,
      {} as any,
      {} as any,
      {
        verify: jest.fn().mockResolvedValue({ id: 'apple-subject' }),
      } as any
    );

    await expect(
      service.routeNativeAuth(
        { provider: 'APPLE', identityToken: 'identity-token' },
        '127.0.0.1',
        'Post0 iOS'
      )
    ).rejects.toThrow('Verified identity does not include an email address');
    expect(organizations.createOrgAndUser).not.toHaveBeenCalled();
  });
});
