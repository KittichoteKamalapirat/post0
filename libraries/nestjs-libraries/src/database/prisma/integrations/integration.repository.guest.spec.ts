import { IntegrationRepository } from './integration.repository';

jest.mock('@gitroom/nestjs-libraries/upload/upload.factory', () => ({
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
  const connect = (id = 'platform-id') => repository.createOrUpdateIntegration(
    undefined, false, 'guest-org', 'Channel', undefined, 'social',
    id, 'youtube', 'token'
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
