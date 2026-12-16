import { Prisma } from '@prisma/client';
import { AuthIdentityRepository } from './auth-identity.repository';
import { isWorkspaceEmpty } from '../organizations/workspace-content';

jest.mock('../organizations/workspace-content', () => ({ isWorkspaceEmpty: jest.fn() }));

const identity = {
  provider: 'GOOGLE' as const,
  namespace: 'https://accounts.google.com',
  subject: 'google-subject',
  email: {
    address: 'creator@example.com',
    verified: true as const,
    authority: 'authoritative' as const,
    delivery: 'direct' as const,
  },
};

const guestMembership = { id: 'guest-membership', userId: 'guest-user', organizationId: 'guest-org' };

function transactionFixture(existingUser: { id: string; email: string; emailVerifiedAt: Date } | null) {
  const guest = {
    id: 'guest-user',
    post0Guest: true,
  };
  const transaction = {
    user: {
      findUnique: jest.fn().mockResolvedValue(existingUser),
      update: jest.fn().mockResolvedValue({ ...guest, email: identity.email.address,
        post0Guest: false }),
    },
    authIdentity: {
      findUnique: jest.fn().mockResolvedValue(existingUser
        ? { userId: existingUser.id, user: existingUser } : null),
      create: jest.fn(),
    },
    userOrganization: {
      findFirst: jest.fn().mockImplementation(({ where }) =>
        where.userId === guest.id ? guestMembership : { organizationId: 'original' }),
      upsert: jest.fn(),
      delete: jest.fn(),
    },
    post0Batch: { updateMany: jest.fn() },
    post0Account: { updateMany: jest.fn() },
    organization: { update: jest.fn() },
  };
  const prisma = { $transaction: jest.fn().mockImplementation((callback) => callback(transaction)) };
  return { transaction, prisma, repository: new AuthIdentityRepository(prisma as any) };
}

describe('Post0 guest claim', () => {
  const returning = { id: 'existing-user', email: identity.email.address, emailVerifiedAt: new Date() };
  beforeEach(() => {
    jest.mocked(isWorkspaceEmpty).mockReset().mockResolvedValue(false);
  });

  it.each(['local', 'native'])('discards an empty guest on %s sign-in', async (method) => {
    jest.mocked(isWorkspaceEmpty).mockResolvedValue(true);
    const { repository, transaction } = transactionFixture(returning);
    const claimed = method === 'local'
      ? await repository.claimGuestForUser('guest-user', returning.id)
      : (await repository.claimGuest(identity, 'guest-user')).organizationId;
    expect(claimed).toBeUndefined();
    expect(transaction.userOrganization.upsert).not.toHaveBeenCalled();
    expect(transaction.userOrganization.delete).toHaveBeenCalledWith({ where: { id: 'guest-membership' } });
    expect(transaction.organization.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ deletedAt: expect.any(Date) }),
    }));
    expect(transaction.user.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ post0Guest: false, deletedAt: expect.any(Date) }),
    }));
  });

  it('preserves the only workspace when the account has no active membership', async () => {
    jest.mocked(isWorkspaceEmpty).mockResolvedValue(true);
    const { repository, transaction } = transactionFixture(returning);
    transaction.userOrganization.findFirst.mockImplementation(({ where }) =>
      where.userId === 'guest-user' ? guestMembership : null);
    await expect(repository.claimGuestForUser('guest-user', returning.id)).resolves.toBe('guest-org');
    expect(transaction.userOrganization.upsert).toHaveBeenCalled();
  });

  it('rejects a stale guest session before transferring anything', async () => {
    const { repository, transaction } = transactionFixture(returning);
    transaction.userOrganization.findFirst.mockResolvedValue(null);
    await expect(repository.claimGuest(identity, 'guest-user')).rejects.toThrow('Guest session');
    expect(transaction.organization.update).not.toHaveBeenCalled();
  });

  it('turns a guest into the new identity without moving its workspace', async () => {
    const { repository, transaction } = transactionFixture(null);
    const result = await repository.claimGuest(identity, 'guest-user');

    expect(result.user.id).toBe('guest-user');
    expect(result.organizationId).toBe('guest-org');
    expect(transaction.user.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ email: identity.email.address, post0Guest: false }),
    }));
    expect(transaction.post0Batch.updateMany).not.toHaveBeenCalled();
    expect(transaction.organization.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'guest-org' }, data: { post0Guest: false },
    }));
  });

  it('moves the guest batch and payer to an existing identity', async () => {
    const existingUser = { id: 'existing-user', email: identity.email.address,
      emailVerifiedAt: new Date() };
    const { repository, transaction } = transactionFixture(existingUser);
    const result = await repository.claimGuest(identity, 'guest-user');

    expect(result.user.id).toBe('existing-user');
    expect(transaction.organization.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ claimedGuestById: returning.id }),
    }));
    expect(transaction.userOrganization.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_organizationId: { userId: 'existing-user', organizationId: 'guest-org' } },
    }));
    expect(transaction.post0Batch.updateMany).toHaveBeenCalledWith({
      where: { organizationId: 'guest-org', userId: 'guest-user' },
      data: { userId: 'existing-user' },
    });
    expect(transaction.post0Account.updateMany).toHaveBeenCalledWith({
      where: { organizationId: 'guest-org', payerUserId: 'guest-user' },
      data: { payerUserId: 'existing-user' },
    });
  });

  it('retries a serialization conflict', async () => {
    const { repository, prisma } = transactionFixture(null);
    const conflict = new Prisma.PrismaClientKnownRequestError('write conflict', {
      code: 'P2034', clientVersion: '6.5.0',
    });
    prisma.$transaction.mockRejectedValueOnce(conflict);

    await expect(repository.claimGuest(identity, 'guest-user')).resolves.toMatchObject({
      organizationId: 'guest-org',
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });
});
