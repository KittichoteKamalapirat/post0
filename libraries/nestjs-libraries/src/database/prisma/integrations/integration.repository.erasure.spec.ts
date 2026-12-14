import { IntegrationRepository } from './integration.repository';

const mockRemove = jest.fn();
jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => ({ removeOrganizationFiles: mockRemove }) },
}));

function setup() {
  const prisma = {
    $transaction: jest.fn(),
    post: { updateMany: jest.fn() },
    media: { updateMany: jest.fn() },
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
  });

  it('keeps the account retryable if the storage provider fails', async () => {
    const { repository, prisma } = setup();
    mockRemove.mockRejectedValueOnce(new Error('storage'));
    await expect(repository.deleteIntegrationsForAccount('guest-org')).rejects.toThrow('storage');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
