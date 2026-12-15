import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ChannelGroupsDto } from '@post0/nestjs-libraries/dtos/integrations/channel.groups.dto';
import { IntegrationRepository } from './integration.repository';

jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => ({}) },
}));

const group = { id: 'tennis', name: 'Tennis', ids: ['ig', 'yt'] };
const body = { organizationId: 'org', revision: 2, groups: [group] };
function setup() {
  const userOrganization = {
    findFirst: jest.fn().mockResolvedValue({
      organization: {
        channelGroups: [
          group,
          { id: 'gone', name: 'Disconnected', ids: ['gone'] },
        ],
        channelGroupsRevision: 2,
        Integration: [{ id: 'ig' }, { id: 'yt' }],
      },
    }),
  };
  const organization = {
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const repository = new IntegrationRepository(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { organization, userOrganization } as never
  );
  return { repository, userOrganization, organization };
}

it('loads shared groups for active members and excludes disconnected channels', async () => {
  const { repository, userOrganization } = setup();
  expect(await repository.channelGroups('org', 'user')).toEqual(body);
  expect(userOrganization.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { organizationId: 'org', userId: 'user', disabled: false },
    })
  );
  userOrganization.findFirst.mockResolvedValueOnce(null);
  await expect(repository.channelGroups('org', 'user', body)).rejects.toThrow(
    ForbiddenException
  );
});
it('preserves ordered overlapping membership and checks the workspace revision', async () => {
  const { repository, organization } = setup();
  const groups = [group, { ...group, id: 'shorts', ids: ['yt', 'ig'] }];
  expect(
    await repository.channelGroups('org', 'user', { ...body, groups })
  ).toEqual({ ...body, groups, revision: 3 });
  expect(organization.updateMany).toHaveBeenCalledWith({
    where: { id: 'org', channelGroupsRevision: 2 },
    data: { channelGroups: groups, channelGroupsRevision: { increment: 1 } },
  });
  organization.updateMany.mockResolvedValueOnce({ count: 0 });
  await expect(
    repository.channelGroups('org', 'user', { ...body, groups: [] })
  ).rejects.toThrow(ConflictException);
});
it('rejects foreign IDs, blank names and duplicate groups without writing', async () => {
  const { repository, organization } = setup();
  for (const groups of [
    [{ ...group, ids: ['foreign'] }],
    [{ ...group, name: '  ' }],
    [group, group],
  ]) {
    await expect(
      repository.channelGroups('org', 'user', { ...body, groups })
    ).rejects.toThrow(BadRequestException);
  }
  expect(organization.updateMany).not.toHaveBeenCalled();
});
it('validates nested group data and allows removing the last group', async () => {
  for (const ids of [[], ['ig', 'ig'], [null]]) {
    expect(
      (
        await validate(
          plainToInstance(ChannelGroupsDto, {
            ...body,
            groups: [{ ...group, ids }],
          })
        )
      ).length
    ).toBeGreaterThan(0);
  }
  expect(
    await validate(plainToInstance(ChannelGroupsDto, { ...body, groups: [] }))
  ).toEqual([]);
});

it('imports legacy customer groups only before the first edit', async () => {
  const { repository, userOrganization } = setup();
  const customer = {
    id: 'legacy',
    orgId: 'org',
    name: 'Tennis',
    deletedAt: null,
  };
  const organization = {
    channelGroupsRevision: 0,
    channelGroups: [],
    Integration: [
      { id: 'ig', customer },
      { id: 'yt', customer },
    ],
  };
  userOrganization.findFirst.mockResolvedValue({ organization });
  expect((await repository.channelGroups('org', 'user')).groups).toEqual([
    { ...group, id: 'legacy' },
  ]);
  organization.channelGroupsRevision = 1;
  expect((await repository.channelGroups('org', 'user')).groups).toEqual([]);
});
