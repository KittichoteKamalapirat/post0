import { UsersService } from './users.service';

describe('guest account deletion', () => {
  it('allows a guest to delete their sole workspace without registering', async () => {
    const users = { deleteAccount: jest.fn() };
    const orgs = {
      getOrgsByUserId: jest.fn().mockResolvedValue([
        { id: 'guest-org', post0Guest: true, users: [{ role: 'SUPERADMIN' }] },
      ]),
      getTeam: jest.fn().mockResolvedValue({
        users: [{ user: { id: 'guest' }, role: 'SUPERADMIN' }],
      }),
      deleteOrganization: jest.fn(),
    };
    const integrations = { deleteIntegrationsForAccount: jest.fn() };
    const service = new UsersService(
      users as never, orgs as never, integrations as never, {} as never
    );
    await service.deleteAccount('guest');
    expect(integrations.deleteIntegrationsForAccount).toHaveBeenCalledWith('guest-org');
    expect(orgs.deleteOrganization).toHaveBeenCalledWith('guest-org');
    expect(users.deleteAccount).toHaveBeenCalledWith('guest');
  });

  it('keeps shared workspaces when another owner remains', async () => {
    const users = { deleteAccount: jest.fn() };
    const orgs = {
      getOrgsByUserId: jest.fn().mockResolvedValue([
        { id: 'shared', users: [{ role: 'SUPERADMIN' }] },
      ]),
      getTeam: jest.fn().mockResolvedValue({
        users: [{ user: { id: 'other' }, role: 'SUPERADMIN' }],
      }),
      deleteTeamMember: jest.fn(),
    };
    const integrations = { deleteIntegrationsForAccount: jest.fn() };
    const service = new UsersService(
      users as never, orgs as never, integrations as never, {} as never
    );
    await service.deleteAccount('member');
    expect(integrations.deleteIntegrationsForAccount).not.toHaveBeenCalled();
    expect(orgs.deleteTeamMember).toHaveBeenCalledWith('shared', 'member');
  });
});
