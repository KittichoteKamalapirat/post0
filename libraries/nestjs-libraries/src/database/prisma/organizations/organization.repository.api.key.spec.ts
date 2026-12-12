import { OrganizationRepository } from './organization.repository';

describe('OrganizationRepository.getOrgByApiKey', () => {
  it('never resolves a guest workspace from its API key', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const repository = new OrganizationRepository(
      { model: { organization: { findFirst } } } as any,
      {} as any,
      {} as any
    );

    await repository.getOrgByApiKey('key');

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { apiKey: 'key', deletedAt: null, post0Guest: false },
      })
    );
  });
});
