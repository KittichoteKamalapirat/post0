import { BadRequestException } from '@nestjs/common';
import { IntegrationService } from './integration.service';

const integration = (id: string, providerIdentifier: string) =>
  ({ id, providerIdentifier } as any);

const createService = (repository: Record<string, jest.Mock>) =>
  new IntegrationService(
    repository as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any
  );

describe('IntegrationService Post0 platform policy', () => {
  it('filters historical unsupported integrations from the list', async () => {
    const repository = {
      getIntegrationsList: jest
        .fn()
        .mockResolvedValue([
          integration('ig', 'instagram-standalone'),
          integration('legacy-ig', 'instagram'),
          integration('tt', 'tiktok'),
          integration('md', 'mastodon'),
          integration('yt', 'youtube'),
        ]),
    };

    const result = await createService(repository).getIntegrationsList('org');

    expect(result.map(({ id }) => id)).toEqual(['ig', 'tt', 'yt']);
  });

  it('returns a supported integration by id', async () => {
    const repository = {
      getIntegrationById: jest
        .fn()
        .mockResolvedValue(integration('yt', 'youtube')),
    };

    await expect(
      createService(repository).getIntegrationById('org', 'yt')
    ).resolves.toEqual(integration('yt', 'youtube'));
  });

  it('does not return an unsupported historical integration by id', async () => {
    const repository = {
      getIntegrationById: jest
        .fn()
        .mockResolvedValue(integration('legacy', 'mastodon')),
    };

    await expect(
      createService(repository).getIntegrationById('org', 'legacy')
    ).resolves.toBeNull();
  });

  it('preserves the not-found result', async () => {
    const repository = {
      getIntegrationById: jest.fn().mockResolvedValue(null),
    };

    await expect(
      createService(repository).getIntegrationById('org', 'missing')
    ).resolves.toBeNull();
  });

  it('rejects unsupported providers before upload or persistence', async () => {
    const repository = {
      createOrUpdateIntegration: jest.fn(),
    };

    await expect(
      createService(repository).createOrUpdateIntegration(
        undefined,
        false,
        'org',
        'Mastodon',
        'https://example.com/picture.jpg',
        'social',
        'external-id',
        'mastodon',
        'token'
      )
    ).rejects.toThrow(
      new BadRequestException('Unsupported Post0 platform: mastodon')
    );
    expect(repository.createOrUpdateIntegration).not.toHaveBeenCalled();
  });
});

describe('channel order workspace switching', () => {
  it('rejects stale user and workspace IDs before saving', () => {
    const repository = { channelOrder: jest.fn() };
    const service = createService(repository);
    for (const [userId, organizationId] of [['old', 'org'], ['me', 'other']]) {
      expect(() => service.channelOrder('org', 'me', { userId, organizationId, ids: ['a'] }))
        .toThrow('Workspace changed');
    }
    expect(repository.channelOrder).not.toHaveBeenCalled();
  });
});
