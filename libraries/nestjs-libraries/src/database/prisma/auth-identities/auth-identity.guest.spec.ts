import { Prisma } from '@prisma/client';
import { AuthIdentityRepository } from './auth-identity.repository';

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

function transactionFixture(existingUser: { id: string; email: string; emailVerifiedAt: Date } | null) {
  const guest = {
    id: 'guest-user',
    post0Guest: true,
    organizations: [{ id: 'guest-membership', organizationId: 'guest-org',
      organization: { post0Guest: true } }],
  };
  const transaction = {
    user: {
      findUnique: jest.fn().mockImplementation(({ where }) =>
        where.id === 'guest-user' ? guest : where.email ? existingUser : null),
      update: jest.fn().mockResolvedValue({ ...guest, email: identity.email.address,
        post0Guest: false }),
    },
    authIdentity: {
      findUnique: jest.fn().mockResolvedValue(existingUser
        ? { userId: existingUser.id, user: existingUser } : null),
      create: jest.fn(),
    },
    userOrganization: { upsert: jest.fn(), delete: jest.fn() },
    post0Batch: { updateMany: jest.fn() },
    post0Account: { updateMany: jest.fn() },
    organization: { update: jest.fn() },
  };
  const prisma = { $transaction: jest.fn().mockImplementation((callback) => callback(transaction)) };
  return { transaction, prisma, repository: new AuthIdentityRepository(prisma as any) };
}

describe('Post0 guest claim', () => {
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
