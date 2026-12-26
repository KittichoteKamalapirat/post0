import { Provider } from '@prisma/client';
import { AuthService as TokenService } from '@post0/helpers/auth/auth.service';
import { AuthService } from './auth.service';
import { NewsletterService } from '@post0/nestjs-libraries/newsletter/newsletter.service';
import { CustomerIoService } from '@post0/nestjs-libraries/customer-io/customer-io.service';
import { AUTH_IDENTITY_NAMESPACES } from '@post0/nestjs-libraries/database/prisma/auth-identities/external-identity';

describe('AuthService native authentication', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'native-auth-test-secret';
    delete process.env.DISABLE_REGISTRATION;
    jest.restoreAllMocks();
  });

  const user = (id: string, email = 'person@gmail.com') =>
    ({ id, email, password: null, emailVerifiedAt: new Date() } as any);

  const makeService = (identity: object, resolutions: object[]) => {
    const resolver = {
      resolve: jest
        .fn()
        .mockImplementation(() => Promise.resolve(resolutions.shift())),
    };
    const organizations = { getCount: jest.fn().mockResolvedValue(0) };
    const service = new AuthService(
      {} as any,
      organizations as any,
      {} as any,
      {} as any,
      { verify: jest.fn().mockResolvedValue(identity) } as any,
      resolver as any,
      {} as any,
      { attachReferral: jest.fn().mockResolvedValue(null) } as any
    );
    return { service, resolver };
  };

  it.each(['guest', undefined])('opens the existing active workspace after guest claim result %s', async (claimed) => {
    const existing = user('returning');
    const service = new AuthService(
      {} as any,
      { getOrgsByUserId: async () => [
        ...(claimed ? [{ id: claimed, users: [{ disabled: false }], _count: { Integration: 2 } }] : []),
        { id: 'disabled', users: [{ disabled: true }], _count: { Integration: 7 } },
        { id: 'empty', users: [{ disabled: false }], _count: { Integration: 0 } },
        { id: 'company', users: [{ disabled: false }], _count: { Integration: 4 } },
      ] } as any,
      {} as any, {} as any,
      { verify: async () => ({}) } as any,
      { claimGuest: async () => ({ user: existing, created: false, organizationId: claimed }) } as any,
      {} as any,
      { attachReferral: jest.fn().mockResolvedValue(null) } as any
    );
    const result = await service.routeNativeAuth({} as any, '127.0.0.1', 'iPhone', 'temporary');
    expect(result.organizationId).toBe('company');
  });

  it('returns the literal user bound to a known subject without email evidence', async () => {
    const existingUser = user('same-user-id');
    const identity = {
      provider: Provider.APPLE,
      namespace: AUTH_IDENTITY_NAMESPACES.APPLE,
      subject: 'apple-subject',
    };
    const { service, resolver } = makeService(identity, [
      { outcome: 'authenticated', user: existingUser },
    ]);

    const result = await service.routeNativeAuth(
      { provider: 'APPLE', identityToken: 'identity-token' },
      '127.0.0.1',
      'Post0 iOS'
    );

    expect(TokenService.verifyJWT(result.jwt)).toMatchObject({
      id: 'same-user-id',
      email: 'person@gmail.com',
    });
    expect(resolver.resolve).toHaveBeenCalledWith(identity);
  });

  it('creates one account only after resolution reports registration required', async () => {
    const createdUser = user('new-user-id', 'relay@privaterelay.appleid.com');
    const identity = {
      provider: Provider.APPLE,
      namespace: AUTH_IDENTITY_NAMESPACES.APPLE,
      subject: 'apple-subject',
      email: {
        address: 'relay@privaterelay.appleid.com',
        verified: true,
        authority: 'authoritative' as const,
        delivery: 'relay' as const,
      },
    };
    const { service, resolver } = makeService(identity, [
      { outcome: 'registrationRequired' },
      {
        outcome: 'created',
        user: createdUser,
        organizationId: 'workspace-id',
      },
    ]);
    jest.spyOn(NewsletterService, 'register').mockResolvedValue(undefined);
    jest.spyOn(CustomerIoService, 'track').mockResolvedValue(undefined);

    const result = await service.routeNativeAuth(
      {
        provider: 'APPLE',
        identityToken: 'identity-token',
        nonce: 'raw-nonce',
      },
      '127.0.0.1',
      'Post0 iOS'
    );

    expect(TokenService.verifyJWT(result.jwt)).toMatchObject({
      id: 'new-user-id',
    });
    expect(result.created).toBe(true);
    expect(resolver.resolve).toHaveBeenNthCalledWith(1, identity);
    expect(resolver.resolve).toHaveBeenNthCalledWith(2, identity, {
      company: 'My workspace',
      ip: '127.0.0.1',
      userAgent: 'Post0 iOS',
    });
    expect(NewsletterService.register).toHaveBeenCalledTimes(1);
    expect(CustomerIoService.track).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'new-user-id', post0Guest: false }),
      'signed_up',
      { source: 'ios', method: Provider.APPLE },
      { signup_source: 'ios' }
    );
  });

  it('returns the canonical user when a second authoritative provider is linked', async () => {
    const existingUser = user('canonical-user-id');
    const appleIdentity = {
      provider: Provider.APPLE,
      namespace: AUTH_IDENTITY_NAMESPACES.APPLE,
      subject: 'apple-subject',
      email: {
        address: 'person@gmail.com',
        verified: true,
        authority: 'authoritative' as const,
        delivery: 'direct' as const,
      },
    };
    const { service } = makeService(appleIdentity, [
      { outcome: 'linked', user: existingUser },
    ]);

    const result = await service.routeNativeAuth(
      { provider: 'APPLE', identityToken: 'identity-token' },
      '127.0.0.1',
      'Post0 iOS'
    );

    expect(TokenService.verifyJWT(result.jwt)).toMatchObject({
      id: 'canonical-user-id',
    });
    expect(result.created).toBe(false);
  });

  it('rejects a non-authoritative email collision instead of silently linking', async () => {
    const identity = {
      provider: Provider.GOOGLE,
      namespace: AUTH_IDENTITY_NAMESPACES.GOOGLE,
      subject: 'google-subject',
      email: {
        address: 'person@example.com',
        verified: true,
        authority: 'non-authoritative' as const,
        delivery: 'direct' as const,
      },
    };
    const { service, resolver } = makeService(identity, [
      { outcome: 'proofRequired' },
    ]);

    await expect(
      service.routeNativeAuth(
        { provider: 'GOOGLE', identityToken: 'identity-token' },
        '127.0.0.1',
        'Post0 iOS'
      )
    ).rejects.toThrow('Account ownership proof is required');
    expect(resolver.resolve).toHaveBeenCalledTimes(1);
  });
});
