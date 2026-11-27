import { IntegrationService } from './integration.service';

const storage = {
  uploadSimple: jest.fn(),
  removeFile: jest.fn(),
};

jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => storage },
}));

const BUCKET = 'https://media.example.com';
const stored = `${BUCKET}/orgs/org/avatar.png`;

const createService = (
  repository: Record<string, jest.Mock>,
  provider: Record<string, jest.Mock> | undefined = undefined,
  refresh = jest.fn()
) =>
  new IntegrationService(
    repository as any,
    {} as any,
    {
      getSocialIntegration: jest.fn().mockReturnValue(provider),
      getChannelInformationProviders: jest.fn().mockReturnValue(['youtube']),
    } as any,
    {} as any,
    { refresh } as any,
    {} as any
  );

describe('IntegrationService channel data retention', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CLOUDFLARE_BUCKET_URL = BUCKET;
    storage.removeFile.mockResolvedValue(undefined);
  });

  it('erases the channel and removes its stored avatar on disconnect', async () => {
    const repository = {
      getIntegrationById: jest.fn().mockResolvedValue({ id: 'yt', picture: stored }),
      deleteChannel: jest.fn().mockResolvedValue({ id: 'yt' }),
      countPictureUsage: jest.fn().mockResolvedValue(0),
    };

    await expect(createService(repository).deleteChannel('org', 'yt')).resolves.toEqual({ id: 'yt' });
    expect(repository.deleteChannel).toHaveBeenCalledWith('org', 'yt');
    expect(storage.removeFile).toHaveBeenCalledWith(stored);
  });

  it('keeps an avatar another channel still uses, and never touches external URLs', async () => {
    const repository = {
      getIntegrationById: jest
        .fn()
        .mockResolvedValueOnce({ id: 'a', picture: stored })
        .mockResolvedValueOnce({ id: 'b', picture: 'https://yt3.ggpht.com/x.png' }),
      deleteChannel: jest.fn().mockResolvedValue({ id: 'a' }),
      countPictureUsage: jest.fn().mockResolvedValue(1),
    };
    const service = createService(repository);

    await service.deleteChannel('org', 'a');
    await service.deleteChannel('org', 'b');
    expect(repository.countPictureUsage).toHaveBeenCalledTimes(1);
    expect(storage.removeFile).not.toHaveBeenCalled();
  });

  it('keeps erasing old disconnected channels when one fails', async () => {
    const repository = {
      getDeletedChannelsWithData: jest.fn().mockResolvedValue([
        { id: 'a', picture: null },
        { id: 'b', picture: stored },
      ]),
      eraseDeletedChannel: jest
        .fn()
        .mockRejectedValueOnce(new Error('db'))
        .mockResolvedValueOnce({ id: 'b' }),
      countPictureUsage: jest.fn().mockResolvedValue(0),
    };

    await expect(createService(repository).eraseDeletedChannels()).resolves.toBe(2);
    expect(repository.eraseDeletedChannel).toHaveBeenCalledTimes(2);
    expect(storage.removeFile).toHaveBeenCalledWith(stored);
  });

  it('refreshes name and avatar, renewing an expired token first', async () => {
    const repository = {
      getIntegrationById: jest.fn().mockResolvedValue({
        id: 'yt',
        internalId: 'UC123',
        providerIdentifier: 'youtube',
        token: 'old',
        tokenExpiration: new Date(Date.now() - 1000),
        picture: stored,
      }),
      updateChannelInformation: jest.fn().mockResolvedValue({ id: 'yt' }),
      countPictureUsage: jest.fn().mockResolvedValue(0),
    };
    const provider = {
      channelInformation: jest.fn().mockResolvedValue({ name: 'New name', picture: 'https://yt3.ggpht.com/new.png' }),
    };
    const refresh = jest.fn().mockResolvedValue({ accessToken: 'fresh' });
    storage.uploadSimple.mockResolvedValue(`${BUCKET}/new.png`);

    await expect(
      createService(repository, provider, refresh).refreshChannelInformation('org', 'yt')
    ).resolves.toBe(true);
    expect(provider.channelInformation).toHaveBeenCalledWith('fresh', 'UC123');
    expect(repository.updateChannelInformation).toHaveBeenCalledWith('yt', {
      name: 'New name',
      picture: `${BUCKET}/new.png`,
    });
    expect(storage.removeFile).toHaveBeenCalledWith(stored);
  });

  it('skips channels whose provider cannot report channel details', async () => {
    const repository = {
      getIntegrationById: jest.fn().mockResolvedValue({ id: 'x', providerIdentifier: 'x' }),
      updateChannelInformation: jest.fn(),
    };

    await expect(createService(repository, {}).refreshChannelInformation('org', 'x')).resolves.toBe(false);
    expect(repository.updateChannelInformation).not.toHaveBeenCalled();
  });
});
