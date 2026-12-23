import { NewsletterService } from '@post0/nestjs-libraries/newsletter/newsletter.service';
import { CustomerIoService } from '@post0/nestjs-libraries/customer-io/customer-io.service';
import { Provider } from '@prisma/client';
import { AuthService as TokenService } from '@post0/helpers/auth/auth.service';
import { AuthService } from './auth.service';
import { AUTH_IDENTITY_NAMESPACES } from '@post0/nestjs-libraries/database/prisma/auth-identities/external-identity';

describe('AuthService web provider authentication', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'web-auth-test-secret';
    jest.restoreAllMocks();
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
      postRegistration: jest.fn(),
      getToken: jest.fn().mockResolvedValue('provider-token'),
      getUser: jest.fn().mockResolvedValue(providerIdentity),
    };
    const resolver = {
      resolve: jest.fn().mockResolvedValue(resolution),
      claimGuest: jest.fn(),
      claimGuestForUser: jest.fn(),
    };
    const attribution = { lead: jest.fn().mockResolvedValue(undefined) };
    const access = { attachReferral: jest.fn().mockResolvedValue(null) };
    const organizations = { getOrgsByUserId: jest.fn().mockResolvedValue([
      { id: 'original', users: [{ disabled: false }], _count: { Integration: 1 } },
    ]) };
    const service = new AuthService(
      {} as any,
      organizations as any,
      {} as any,
      { getProvider: jest.fn().mockReturnValue(provider) } as any,
      {} as any,
      resolver as any,
      attribution as any,
      access as any
    );
    return { service, resolver, providerIdentity, provider, attribution, access };
  };

  const signup = { providerToken: 'provider-token', company: 'Acorn', attribution: {} } as any;

  it('registers a provider on the existing guest workspace without creating another', async () => {
    const { service, resolver, provider, attribution } = makeService({ outcome: 'registrationRequired' });
    jest.spyOn(service, 'canRegister').mockResolvedValue(true);
    jest.spyOn(NewsletterService, 'register').mockResolvedValue(undefined);
    jest.spyOn(CustomerIoService, 'track').mockResolvedValue(undefined);
    const user = { id: 'guest', email: 'person@gmail.com' };
    resolver.claimGuest.mockResolvedValue({ created: true, organizationId: 'guest-org', user });
    const result = await service.routeAuth(Provider.GOOGLE, signup, 'ip', 'agent', false, 'guest');
    expect(result.organizationId).toBe('guest-org');
    expect(resolver.resolve).toHaveBeenCalledTimes(1);
    expect(resolver.claimGuestForUser).not.toHaveBeenCalled();
    expect(resolver.claimGuest).toHaveBeenCalledWith(expect.anything(), 'guest', {
      company: 'Acorn', ip: 'ip', userAgent: 'agent',
    });
    expect(attribution.lead).toHaveBeenCalledWith(user, signup.attribution);
    expect(provider.postRegistration).toHaveBeenCalledWith('provider-token', 'guest-org');
    expect(NewsletterService.register).toHaveBeenCalledWith(user.email);
    expect(CustomerIoService.track).toHaveBeenCalledWith(
      { ...user, createdAt: expect.any(Date), post0Guest: false },
      'signed_up',
      { source: 'web', method: Provider.GOOGLE },
      { signup_source: 'web' }
    );
  });

  it('links a provider sign-up to the workspace whose invite link it came from', async () => {
    const { service, resolver, access } = makeService({ outcome: 'registrationRequired' });
    jest.spyOn(service, 'canRegister').mockResolvedValue(true);
    jest.spyOn(NewsletterService, 'register').mockResolvedValue(undefined);
    jest.spyOn(CustomerIoService, 'track').mockResolvedValue(undefined);
    const user = { id: 'guest', email: 'person@gmail.com' };
    resolver.claimGuest.mockResolvedValue({ created: true, organizationId: 'guest-org', user });
    await service.routeAuth(
      Provider.GOOGLE,
      { ...signup, attribution: { ref: 'inviteCode1' } },
      'ip', 'agent', false, 'guest'
    );
    expect(access.attachReferral).toHaveBeenCalledWith('guest-org', 'inviteCode1');
  });

  it.each([
    ['proofRequired', 'Account ownership proof is required'],
    ['registrationRequired', 'Registration is disabled'],
  ])('preserves the provider signup gate for %s', async (outcome, error) => {
    const { service, resolver } = makeService({ outcome });
    jest.spyOn(service, 'canRegister').mockResolvedValue(false);
    await expect(service.routeAuth(Provider.GOOGLE, signup, 'ip', 'agent', false, 'guest')).rejects.toThrow(error);
    expect(resolver.claimGuest).not.toHaveBeenCalled();
    expect(resolver.claimGuestForUser).not.toHaveBeenCalled();
  });

  it('claims the guest on an existing web OAuth login and reopens the original workspace', async () => {
    const { service, resolver } = makeService({ outcome: 'authenticated', user: { id: 'returning' } });
    resolver.claimGuestForUser.mockResolvedValue('guest-org');
    const result = await service.checkExists(Provider.GOOGLE, 'code', undefined, 'nonce', 'nonce', false, 'guest');
    expect(resolver.claimGuestForUser).toHaveBeenCalledWith('guest', 'returning');
    expect(result.organizationId).toBe('original');
  });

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
