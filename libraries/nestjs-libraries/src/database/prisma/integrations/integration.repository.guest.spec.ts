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
  const connect = (id = 'platform-id', timezone?: number) => repository.createOrUpdateIntegration(
    undefined, false, 'guest-org', 'Channel', undefined, 'social',
    id, 'youtube', 'token', undefined, undefined, undefined, undefined,
    undefined, timezone
  );
  return { connect, transaction, prisma };
};

describe('guest channel connections', () => {
  it('adds a new account without counting existing channels', async () => {
    const { connect, transaction } = makeRepository(null, 50);
    await expect(connect()).resolves.toEqual({ id: 'new-channel' });
    expect(transaction.integration.count).not.toHaveBeenCalled();
  });

  it('allows two simultaneous connections beyond the former cap', async () => {
    const { connect, transaction } = makeRepository(null, 3);
    await Promise.all([connect('first'), connect('second')]);
    expect(transaction.integration.upsert).toHaveBeenCalledTimes(2);
  });
});

describe('first posting times', () => {
  const times = async (timezone?: number) => {
    const { connect, transaction } = makeRepository(null, 0);
    await connect('platform-id', timezone);
    const { postingTimes } = transaction.integration.upsert.mock.calls[0][0].create;
    return postingTimes && JSON.parse(postingTimes).map((p: { time: number }) => p.time);
  };

  it('starts in the daytime for someone in UTC, where the offset is 0', async () => {
    expect(await times(0)).toEqual([560, 850, 1140]);
  });

  it('shifts the times by the offset, and keeps the defaults without one', async () => {
    expect(await times(420)).toEqual([140, 430, 720]);
    expect(await times(NaN)).toBeUndefined();
    expect(await times()).toBeUndefined();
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
