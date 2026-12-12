import { ForbiddenException } from '@nestjs/common';
import { IntegrationRepository } from './integration.repository';

jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => ({}) },
}));

const makeRepository = (existing: { id: string; deletedAt: Date | null } | null, count: number) => {
  const transaction = {
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'guest-org' }]),
    organization: { findUnique: jest.fn().mockResolvedValue({ post0Guest: true }) },
    integration: {
      findUnique: jest.fn().mockResolvedValue(existing),
      count: jest.fn().mockResolvedValue(count),
      upsert: jest.fn().mockResolvedValue({ id: existing?.id ?? 'new-channel' }),
    },
  };
  const prisma = {
    $transaction: jest.fn((work: (client: typeof transaction) => unknown) => work(transaction)),
  };
  const repository = new IntegrationRepository(
    {} as never, {} as never, {} as never, {} as never,
    {} as never, {} as never, prisma as never
  );
  const connect = () => repository.createOrUpdateIntegration(
    undefined, false, 'guest-org', 'Channel', undefined, 'social',
    'platform-id', 'youtube', 'token'
  );
  return { connect, transaction, prisma };
};

describe('guest channel limit at integration write', () => {
  it('rejects a fourth channel before upsert', async () => {
    const { connect, transaction, prisma } = makeRepository(null, 3);
    await expect(connect()).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(transaction.$queryRaw).toHaveBeenCalledTimes(1);
    expect(transaction.integration.upsert).not.toHaveBeenCalled();
  });

  it('allows a reconnect when three channels already exist', async () => {
    const { connect, transaction } = makeRepository({ id: 'existing', deletedAt: null }, 3);
    await expect(connect()).resolves.toEqual({ id: 'existing' });
    expect(transaction.integration.count).not.toHaveBeenCalled();
    expect(transaction.integration.upsert).toHaveBeenCalledTimes(1);
  });

  it('serializes two callbacks racing for the last slot', async () => {
    let connected = 2;
    let lockTail = Promise.resolve();
    const prisma = {
      $transaction: async (work: (client: any) => Promise<unknown>) => {
        let unlock = () => {};
        let locked = false;
        const transaction = {
          $queryRaw: async () => {
            const previous = lockTail;
            lockTail = new Promise<void>((resolve) => { unlock = resolve; });
            await previous;
            locked = true;
          },
          organization: { findUnique: async () => ({ post0Guest: true }) },
          integration: {
            findUnique: async () => null,
            count: async () => connected,
            upsert: async () => ({ id: `channel-${++connected}` }),
          },
        };
        try {
          return await work(transaction);
        } finally {
          if (locked) unlock();
        }
      },
    };
    const repository = new IntegrationRepository(
      {} as never, {} as never, {} as never, {} as never,
      {} as never, {} as never, prisma as never
    );
    const connect = (id: string) => repository.createOrUpdateIntegration(
      undefined, false, 'guest-org', 'Channel', undefined, 'social',
      id, 'youtube', 'token'
    );
    const results = await Promise.allSettled([connect('first'), connect('second')]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(connected).toBe(3);
  });
});

describe('disconnected channel data', () => {
  it('takes the fresh name when a disconnected channel is connected again', async () => {
    const { connect, transaction } = makeRepository({ id: 'existing', deletedAt: new Date() }, 0);
    transaction.organization.findUnique.mockResolvedValue({ post0Guest: false });
    await connect();
    expect(transaction.integration.upsert.mock.calls[0][0].update.name).toBe('Channel');
  });

  it('takes the current platform name when a live channel reconnects', async () => {
    const { connect, transaction } = makeRepository({ id: 'existing', deletedAt: null }, 0);
    transaction.organization.findUnique.mockResolvedValue({ post0Guest: false });
    await connect();
    expect(transaction.integration.upsert.mock.calls[0][0].update.name).toBe('Channel');
    expect(transaction.integration.upsert.mock.calls[0][0].update.customName).toBeUndefined();
  });
});
