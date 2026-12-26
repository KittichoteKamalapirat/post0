import { Provider } from '@prisma/client';
import { CreateOrgUserDto } from '@post0/nestjs-libraries/dtos/auth/create.org.user.dto';
import { LoginUserDto } from '@post0/nestjs-libraries/dtos/auth/login.user.dto';
import { AuthService } from './auth.service';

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
        {} as any,
      { attachReferral: jest.fn().mockResolvedValue(null) } as any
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
