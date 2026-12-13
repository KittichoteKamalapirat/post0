import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { IntegrationRepository } from './integration.repository';

jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => ({}) },
}));

function setup() {
  const userOrganization = {
    findFirst: jest.fn().mockResolvedValue({
      id: 'membership',
      channelOrder: ['a', 'removed', 'pinterest', 'b'],
      organization: { Integration: ['a', 'b', 'pinterest', 'new'].map(id => ({ id })) },
    }),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const repository = new IntegrationRepository(
    {} as never, {} as never, {} as never, {} as never,
    {} as never, {} as never, { userOrganization } as never
  );
  return { repository, userOrganization };
}

describe('channel order', () => {
  it('returns only current channel IDs for this member in this workspace', async () => {
    const { repository, userOrganization } = setup();
    await expect(repository.channelOrder('org', 'me')).resolves.toEqual({
      organizationId: 'org', userId: 'me', ids: ['a', 'pinterest', 'b'],
    });
    expect(userOrganization.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { organizationId: 'org', userId: 'me', disabled: false },
    }));
    expect(userOrganization.updateMany).not.toHaveBeenCalled();
  });

  it('preserves omitted groups and platforms while reordering a subset', async () => {
    const { repository, userOrganization } = setup();
    const ids = ['b', 'pinterest', 'a', 'new'];
    await expect(repository.channelOrder('org', 'me', ['b', 'a'])).resolves.toEqual({
      organizationId: 'org', userId: 'me', ids,
    });
    expect(userOrganization.updateMany).toHaveBeenCalledWith({
      where: { id: 'membership', userId: 'me', organizationId: 'org', disabled: false,
        channelOrder: { equals: ['a', 'removed', 'pinterest', 'b'] } },
      data: { channelOrder: ids },
    });
  });

  it('rejects foreign or duplicated IDs and disabled memberships', async () => {
    const { repository, userOrganization } = setup();
    for (const ids of [['a', 'a'], ['a', 'foreign'], ['removed'], []]) {
      await expect(repository.channelOrder('org', 'me', ids)).rejects.toThrow(BadRequestException);
    }
    userOrganization.findFirst.mockResolvedValue(null);
    await expect(repository.channelOrder('org', 'me', ['a'])).rejects.toThrow(ForbiddenException);
    expect(userOrganization.updateMany).not.toHaveBeenCalled();
  });

  it('does not overwrite concurrent moves or a membership change', async () => {
    const { repository, userOrganization } = setup();
    userOrganization.updateMany.mockResolvedValue({ count: 0 });
    await expect(repository.channelOrder('org', 'me', ['b', 'a'])).rejects.toThrow(ConflictException);
  });
});
