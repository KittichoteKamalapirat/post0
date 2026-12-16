import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma.service';
import { AuthIdentityRepository } from '../auth-identities/auth-identity.repository';
import { WorkspaceRepository } from './workspace.repository';
import { WorkspaceService } from './workspace.service';

jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => ({}) },
}));

// Use a disposable, migrated local DB only. Never use the application's DB by default.
const url = process.env.POST0_WORKSPACE_TEST_URL;
const integration =
  url && new URL(url).hostname === '127.0.0.1' ? describe : describe.skip;

integration('workspace lifecycle in PostgreSQL', () => {
  let db: PrismaService;
  let auth: AuthIdentityRepository;
  let service: WorkspaceService;
  const erase = jest.fn();
  const displayPlan = jest.fn();
  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url }) as PrismaService;
    auth = new AuthIdentityRepository(db);
    service = new WorkspaceService(
      new WorkspaceRepository(db),
      { enabled: () => true, displayPlan } as any,
      { deleteIntegrationsForAccount: erase } as any
    );
  });
  afterAll(async () => {
    await db.$disconnect();
  });
  beforeEach(() => {
    erase.mockClear();
    displayPlan.mockReset().mockResolvedValue('free');
  });

  async function create(guest = false) {
    const org = await db.organization.create({
      data: {
        name: 'My workspace',
        post0Guest: guest,
        users: {
          create: {
            role: 'SUPERADMIN',
            user: {
              create: {
                email: randomUUID() + '@example.invalid',
                timezone: 0,
                post0Guest: guest,
              },
            },
          },
        },
      },
      select: { id: true, users: { select: { userId: true } } },
    });
    return { orgId: org.id, userId: org.users[0].userId };
  }

  it('retires repeated empty guests but keeps a first workspace and any billing history', async () => {
    const { userId, orgId } = await create();
    for (let i = 0; i < 2; i++) {
      const guest = await create(true);
      expect(
        await auth.claimGuestForUser(guest.userId, userId)
      ).toBeUndefined();
      expect(
        await db.organization.count({
          where: { id: guest.orgId, deletedAt: null },
        })
      ).toBe(0);
    }
    expect(await db.userOrganization.count({ where: { userId } })).toBe(1);
    await expect(service.remove(userId, orgId)).rejects.toThrow(
      'Keep at least one'
    );
    const paid = await create(true);
    await db.organization.update({
      where: { id: paid.orgId },
      data: { paymentId: 'customer' },
    });
    expect(await auth.claimGuestForUser(paid.userId, userId)).toBe(paid.orgId);
    expect((await service.actions(userId, orgId)).mergeSources).toEqual([]);
  });

  it('promotes a guest in place on first signup and never discards a returning user’s only workspace', async () => {
    const first = await create(true);
    const signedUp = await auth.registerGuestLocal(
      first.userId,
      randomUUID() + '@example.invalid',
      'fixture',
      true
    );
    expect(signedUp.organizationId).toEqual(first.orgId);
    const guest = await create(true);
    await db.userOrganization.updateMany({
      where: { userId: first.userId },
      data: { disabled: true },
    });
    expect(await auth.claimGuestForUser(guest.userId, first.userId)).toBe(
      guest.orgId
    );
    expect(
      await db.userOrganization.count({
        where: { userId: first.userId, disabled: false },
      })
    ).toBe(1);
  });

  it('moves the channel, draft and upload together only after explicit owner consent', async () => {
    const { userId, orgId } = await create();
    const guest = await create(true);
    const organizationId = guest.orgId;
    const channel = await db.integration.create({
      data: {
        organizationId,
        internalId: randomUUID(),
        name: 'Channel',
        providerIdentifier: 'youtube',
        type: 'social',
        token: 'fixture',
      },
    });
    const draft = await db.post.create({
      data: {
        organizationId,
        integrationId: channel.id,
        content: 'draft',
        state: 'DRAFT',
        group: randomUUID(),
        publishDate: new Date(),
      },
    });
    const media = await db.media.create({
      data: { organizationId, name: 'photo', path: '/uploads/photo' },
    });
    expect(await auth.claimGuestForUser(guest.userId, userId)).toBe(
      organizationId
    );
    expect((await service.actions(userId, orgId)).mergeSources).toEqual([
      { id: organizationId, name: 'My workspace' },
    ]);
    await expect(service.remove(userId, organizationId)).rejects.toThrow(
      'Disconnect'
    );
    await db.post.update({ where: { id: draft.id }, data: { state: 'QUEUE' } });
    await expect(service.remove(userId, organizationId)).rejects.toThrow(
      'scheduled'
    );
    await expect(service.merge(userId, orgId, organizationId)).rejects.toThrow(
      'no longer'
    );
    await db.post.update({ where: { id: draft.id }, data: { state: 'DRAFT' } });
    const duplicate = await db.integration.create({
      data: {
        organizationId: orgId,
        internalId: channel.internalId,
        name: 'Same channel',
        providerIdentifier: 'youtube',
        type: 'social',
        token: 'fixture',
      },
    });
    await expect(service.merge(userId, orgId, organizationId)).rejects.toThrow(
      'no longer'
    );
    await db.integration.delete({ where: { id: duplicate.id } });
    await expect(
      service.merge((await create()).userId, orgId, organizationId)
    ).rejects.toThrow();
    displayPlan.mockResolvedValue('apple');
    await expect(service.merge(userId, orgId, organizationId)).rejects.toThrow(
      'subscription'
    );
    expect(erase).not.toHaveBeenCalled();
    displayPlan.mockResolvedValue('free');
    await service.merge(userId, orgId, organizationId);
    expect(erase).toHaveBeenCalledWith(organizationId);
    expect(await service.merges(userId, orgId)).toEqual({
      orgId,
      sourceIds: [organizationId],
    });
    expect((await service.merges(guest.userId, orgId)).sourceIds).toEqual([]);
    expect(await db.post.findUnique({ where: { id: draft.id } })).toMatchObject(
      { organizationId: orgId, content: 'draft' }
    );
    expect(
      await db.integration.count({
        where: { id: channel.id, organizationId: orgId },
      })
    ).toBe(1);
    expect(
      await db.media.count({ where: { id: media.id, organizationId: orgId } })
    ).toBe(1);
    await expect(
      service.merge(userId, orgId, organizationId)
    ).rejects.toThrow();
    expect(await db.userOrganization.count({ where: { userId } })).toBe(1);
  });

  it('refuses paid, unverifiable and shared workspaces, then returns the surviving ID', async () => {
    const { userId, orgId } = await create();
    const second = await db.organization.create({
      data: {
        name: 'Other',
        users: { create: { userId, role: 'SUPERADMIN' } },
      },
    });
    const other = await create();
    const member = await db.userOrganization.create({
      data: { organizationId: orgId, userId: other.userId },
    });
    await expect(service.remove(userId, orgId)).rejects.toThrow('members');
    await expect(service.remove(other.userId, orgId)).rejects.toThrow('owner');
    await db.userOrganization.delete({ where: { id: member.id } });
    for (const plan of ['stripe', 'apple', 'unavailable']) {
      displayPlan.mockResolvedValue(plan);
      await expect(service.remove(userId, orgId)).rejects.toThrow();
    }
    expect(erase).not.toHaveBeenCalled();
    displayPlan.mockResolvedValue('free');
    erase.mockRejectedValueOnce(new Error('storage temporarily offline'));
    expect(await service.remove(userId, orgId)).toBe(second.id);
    await db.organization.update({
      where: { id: orgId },
      data: { erasureDueAt: new Date(0) },
    });
    await service.retryErasures();
    await service.retryErasures();
    expect(erase).toHaveBeenCalledTimes(2);
    expect(erase).toHaveBeenCalledWith(orgId);
    expect(await db.userOrganization.count({ where: { userId } })).toBe(1);
  });
});
