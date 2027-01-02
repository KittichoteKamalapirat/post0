import { IntegrationRepository } from './integration.repository';

const mockRemove = jest.fn();
const mockRemoveFile = jest.fn();
let mockStorage: Record<string, unknown>;
jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => mockStorage },
}));

function setup(storage: Record<string, unknown> = { removeOrganizationFiles: mockRemove }) {
  mockStorage = storage;
  const prisma = {
    $transaction: jest.fn(),
    post: { updateMany: jest.fn() },
    media: { updateMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    inspiration: { deleteMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    hookScore: { deleteMany: jest.fn() },
    listener: { deleteMany: jest.fn() },
    seoTracker: { deleteMany: jest.fn() },
    seoRankTracker: { deleteMany: jest.fn() },
    seoSiteAudit: { deleteMany: jest.fn() },
    seoSiteSnapshot: { deleteMany: jest.fn() },
    seoWebsite: { deleteMany: jest.fn() },
    seoPlanDone: { deleteMany: jest.fn() },
    seoStrengthSite: { deleteMany: jest.fn() },
    seoStrengthReading: { deleteMany: jest.fn() },
    agentNote: { deleteMany: jest.fn() },
    leagueMember: { deleteMany: jest.fn() },
    launchpadProduct: { deleteMany: jest.fn() },
    errors: { deleteMany: jest.fn() },
    comments: { deleteMany: jest.fn() },
    notifications: { deleteMany: jest.fn() },
    oAuthAuthorization: { deleteMany: jest.fn() },
  };
  const integration = { findMany: jest.fn().mockResolvedValue([]) };
  const repository = new IntegrationRepository(
    { model: { integration } } as never, {} as never, {} as never,
    {} as never, {} as never, {} as never, prisma as never
  );
  return { repository, prisma };
}

describe('account removal', () => {
  it('erases drafts, deleted content, upload metadata and OAuth grants within the workspace', async () => {
    const { repository, prisma } = setup();
    await repository.deleteIntegrationsForAccount('guest-org');
    const where = { organizationId: 'guest-org' };
    expect(mockRemove).toHaveBeenCalledWith('guest-org');
    expect(prisma.post.updateMany).toHaveBeenCalledWith({
      where, data: expect.objectContaining({ content: '', image: null, settings: null }),
    });
    expect(prisma.media.updateMany).toHaveBeenCalledWith({
      where, data: expect.objectContaining({ path: '', thumbnail: null }),
    });
    expect(prisma.oAuthAuthorization.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.inspiration.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.hookScore.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.listener.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.seoTracker.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.seoRankTracker.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.seoSiteAudit.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.seoSiteSnapshot.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.seoWebsite.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.seoPlanDone.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.seoStrengthSite.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.seoStrengthReading.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.leagueMember.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.launchpadProduct.deleteMany).toHaveBeenCalledWith({ where });
    expect(prisma.agentNote.deleteMany).toHaveBeenCalledWith({
      where: { integration: where },
    });
  });

  it('removes the stored covers of saved links when the storage has no workspace prefix', async () => {
    process.env.FRONTEND_URL = 'https://app.example';
    const { repository, prisma } = setup({ removeFile: mockRemoveFile });
    prisma.media.findMany.mockResolvedValue([{ path: 'https://app.example/uploads/2026/12/18/a.png' }]);
    prisma.inspiration.findMany.mockResolvedValue([
      { cover: 'https://app.example/uploads/2026/12/18/cover.jpg' },
      { cover: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' },
    ]);

    await repository.deleteIntegrationsForAccount('guest-org');

    expect(prisma.inspiration.findMany).toHaveBeenCalledWith({
      where: { organizationId: 'guest-org', cover: { not: null } },
      select: { cover: true },
    });
    expect(mockRemoveFile.mock.calls).toEqual([
      ['https://app.example/uploads/2026/12/18/a.png'],
      ['https://app.example/uploads/2026/12/18/cover.jpg'],
    ]);
    expect(prisma.inspiration.deleteMany).toHaveBeenCalledWith({
      where: { organizationId: 'guest-org' },
    });
  });

  it('keeps the account retryable if the storage provider fails', async () => {
    const { repository, prisma } = setup();
    mockRemove.mockRejectedValueOnce(new Error('storage'));
    await expect(repository.deleteIntegrationsForAccount('guest-org')).rejects.toThrow('storage');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
