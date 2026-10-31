import { Provider } from '@prisma/client';
import { CreateOrgUserDto } from '@gitroom/nestjs-libraries/dtos/auth/create.org.user.dto';
import { LoginUserDto } from '@gitroom/nestjs-libraries/dtos/auth/login.user.dto';
import { AuthService } from './auth.service';
import { AuthService as TokenService } from '@gitroom/helpers/auth/auth.service';

describe('AuthService local authentication', () => {
  const makeService = (existingUser: object | null) => {
    const users = {
      getUserByEmail: jest.fn().mockResolvedValue(existingUser),
    };
    const organizations = {
      createLocalOrganizationAndUser: jest.fn(),
      getCount: jest.fn(),
    };
    return {
      users,
      organizations,
      service: new AuthService(
        users as any,
        organizations as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any
      ),
    };
  };

  it('normalizes registration email and rejects a canonical-email collision', async () => {
    const { service, users, organizations } = makeService({
      id: 'external-user',
      email: 'person@example.com',
      password: null,
    });
    const body = Object.assign(new CreateOrgUserDto(), {
      provider: Provider.LOCAL,
      email: ' Person@Example.COM ',
      password: 'long-enough-password',
      company: 'Example',
      providerToken: '',
      datafast_visitor_id: '',
    });

    await expect(
      service.routeAuth(Provider.LOCAL, body, '127.0.0.1', 'browser')
    ).rejects.toThrow('Email already exists');
    expect(users.getUserByEmail).toHaveBeenCalledWith('person@example.com');
    expect(organizations.createLocalOrganizationAndUser).not.toHaveBeenCalled();
  });

  it('does not treat an external-only account as a local credential', async () => {
    const { service } = makeService({
      id: 'external-user',
      email: 'person@example.com',
      password: null,
      activated: true,
    });
    const body = Object.assign(new LoginUserDto(), {
      provider: Provider.LOCAL,
      email: 'PERSON@EXAMPLE.COM',
      password: 'long-enough-password',
      providerToken: '',
      datafast_visitor_id: '',
    });

    await expect(
      service.routeAuth(Provider.LOCAL, body, '127.0.0.1', 'browser')
    ).rejects.toThrow('Invalid user name or password');
  });
});

describe('AuthService guest email claim', () => {
  afterEach(() => jest.restoreAllMocks());

  it('registers the guest user in its existing workspace', async () => {
    jest.spyOn(TokenService, 'signJWT').mockReturnValue('session');
    const user = { id: 'guest-user', email: 'creator@example.com', activated: true };
    const identities = {
      registerGuestLocal: jest.fn().mockResolvedValue({ user, organizationId: 'guest-org' }),
    };
    const organizations = { createLocalOrganizationAndUser: jest.fn() };
    const email = { hasProvider: jest.fn().mockReturnValue(false), sendEmail: jest.fn() };
    const service = new AuthService(
      { getUserByEmail: jest.fn().mockResolvedValue(null) } as any,
      organizations as any, {} as any, email as any, {} as any,
      {} as any, identities as any
    );
    const body = Object.assign(new CreateOrgUserDto(), {
      provider: Provider.LOCAL, email: 'Creator@Example.com',
      password: 'long-enough-password', company: 'My workspace',
    });

    const result = await service.routeAuth(Provider.LOCAL, body, '127.0.0.1',
      'Post0 iOS', undefined, 'guest-user');

    expect(result.organizationId).toBe('guest-org');
    expect(identities.registerGuestLocal).toHaveBeenCalledWith('guest-user',
      'creator@example.com', expect.any(String), true);
    expect(organizations.createLocalOrganizationAndUser).not.toHaveBeenCalled();
  });

  it('moves the guest workspace after an existing account signs in', async () => {
    jest.spyOn(TokenService, 'signJWT').mockReturnValue('session');
    jest.spyOn(TokenService, 'comparePassword').mockReturnValue(true);
    const user = { id: 'existing-user', email: 'creator@example.com',
      password: 'stored-hash', activated: true };
    const identities = { claimGuestForUser: jest.fn().mockResolvedValue('guest-org') };
    const service = new AuthService(
      { getUserByEmail: jest.fn().mockResolvedValue(user) } as any,
      {} as any, {} as any, {} as any, {} as any,
      {} as any, identities as any
    );
    const body = Object.assign(new LoginUserDto(), {
      provider: Provider.LOCAL, email: 'creator@example.com', password: 'password',
    });

    const result = await service.routeAuth(Provider.LOCAL, body, '127.0.0.1',
      'Post0 iOS', undefined, 'guest-user');

    expect(result.organizationId).toBe('guest-org');
    expect(identities.claimGuestForUser).toHaveBeenCalledWith('guest-user', 'existing-user');
  });
});
