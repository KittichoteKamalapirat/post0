import { Provider } from '@prisma/client';
import { AuthService as TokenService } from '@gitroom/helpers/auth/auth.service';
import { AuthService } from './auth.service';
import { AUTH_IDENTITY_NAMESPACES } from '@gitroom/nestjs-libraries/database/prisma/auth-identities/external-identity';

describe('AuthService web provider authentication', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'web-auth-test-secret';
  });

  const makeService = (resolution: object) => {
    const providerIdentity = {
      namespace: AUTH_IDENTITY_NAMESPACES.GOOGLE,
      subject: 'google-subject',
      email: {
        address: 'person@gmail.com',
        verified: true,
        authority: 'authoritative' as const,
        delivery: 'direct' as const,
      },
    };
    const provider = {
      getToken: jest.fn().mockResolvedValue('provider-token'),
      getUser: jest.fn().mockResolvedValue(providerIdentity),
    };
    const resolver = { resolve: jest.fn().mockResolvedValue(resolution) };
    const service = new AuthService(
      {} as any,
      {} as any,
      {} as any,
      { getProvider: jest.fn().mockReturnValue(provider) } as any,
      {} as any,
      resolver as any,
      {} as any
    );
    return { service, resolver, providerIdentity };
  };

  it('uses the shared resolver for the exists choreography and returns the linked user', async () => {
    const { service, resolver, providerIdentity } = makeService({
      outcome: 'linked',
      user: { id: 'canonical-user', email: 'person@gmail.com', password: null },
    });

    const result = await service.checkExists(
      Provider.GOOGLE,
      'authorization-code',
      'https://post0.ai/settings'
    );

    expect(TokenService.verifyJWT(result.jwt!)).toMatchObject({
      id: 'canonical-user',
    });
    expect(resolver.resolve).toHaveBeenCalledWith({
      ...providerIdentity,
      provider: Provider.GOOGLE,
    });
  });

  it('keeps the provider token transport when registration is required', async () => {
    const { service } = makeService({ outcome: 'registrationRequired' });

    await expect(
      // web flow: the state nonce has to match its cookie
      service.checkExists(
        Provider.GOOGLE,
        'authorization-code',
        undefined,
        'state-nonce',
        'state-nonce'
      )
    ).resolves.toEqual({ token: 'provider-token' });
  });
});
