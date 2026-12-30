import { AnalyticsUnavailable } from '@post0/nestjs-libraries/integrations/social.abstract';
import { InstagramProvider } from './instagram.provider';
import { InstagramStandaloneProvider } from './instagram.standalone.provider';

const sizes: Record<string, { width: number; height: number }> = {
  'square.jpg': { width: 1080, height: 1080 },
  'portrait.jpg': { width: 1080, height: 1350 },
  'landscape.jpg': { width: 1910, height: 1000 },
  'banner.png': { width: 721, height: 142 },
  'tall.png': { width: 1080, height: 1920 },
};

const media = (...paths: string[]) => [
  paths.map((path, index) => ({ id: `${index}`, path })),
];

const mockDimensions = () =>
  jest
    .spyOn(InstagramProvider.prototype as any, 'getImageDimensions')
    .mockImplementation(async (path: string) => {
      if (!sizes[path]) {
        throw new Error('unreadable');
      }
      return sizes[path];
    });

describe('Instagram aspect ratio check', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('accepts feed images between 4:5 and 1.91:1', async () => {
    mockDimensions();
    await expect(
      new InstagramProvider().checkValidity(
        media('square.jpg', 'portrait.jpg', 'landscape.jpg'),
        { post_type: 'post' }
      )
    ).resolves.toBe(true);
  });

  it('names the first feed image with an unsupported shape', async () => {
    mockDimensions();
    await expect(
      new InstagramProvider().checkValidity(
        media('square.jpg', 'banner.png'),
        { post_type: 'post' }
      )
    ).resolves.toBe(
      'Image 2 is 721x142, Instagram needs an aspect ratio between 4:5 (portrait) and 1.91:1 (landscape)'
    );
  });

  it('refuses a 9:16 image in the feed but allows it in a story', async () => {
    mockDimensions();
    const provider = new InstagramProvider();
    await expect(
      provider.checkValidity(media('tall.png'), { post_type: 'post' })
    ).resolves.toContain('Image 1 is 1080x1920');
    await expect(
      provider.checkValidity(media('tall.png'), { post_type: 'story' })
    ).resolves.toBe(true);
  });

  it('skips videos and images it cannot read', async () => {
    const dimensions = mockDimensions();
    await expect(
      new InstagramProvider().checkValidity(
        media('clip.mp4', 'missing.jpg'),
        { post_type: 'post' }
      )
    ).resolves.toBe(true);
    expect(dimensions).toHaveBeenCalledTimes(1);
  });

  it('applies the same check to Instagram standalone', async () => {
    mockDimensions();
    await expect(
      new InstagramStandaloneProvider().checkValidity(media('banner.png'), {
        post_type: 'post',
      })
    ).resolves.toContain('Image 1 is 721x142');
  });
});

describe('Instagram carousel size', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('accepts 20 images and refuses 21', async () => {
    mockDimensions();
    const provider = new InstagramProvider();
    await expect(
      provider.checkValidity(media(...Array(20).fill('square.jpg')), {
        post_type: 'post',
      })
    ).resolves.toBe(true);
    await expect(
      provider.checkValidity(media(...Array(21).fill('square.jpg')), {
        post_type: 'post',
      })
    ).resolves.toBe(
      'Instagram carousel only supports up to 20 media attachments'
    );
  });
});

describe('Instagram account analytics', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reports analytics as unavailable when Meta refuses the insights permission', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      json: async () => ({
        error: {
          message: 'Application does not have permission for this action',
          code: 10,
        },
      }),
    } as any);

    await expect(
      new InstagramStandaloneProvider().analytics('account-1', 'token', 7)
    ).rejects.toBeInstanceOf(AnalyticsUnavailable);
  });
});

describe('Instagram post analytics', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('logs the Graph API error instead of dropping it', async () => {
    const graphError = {
      message: 'Unsupported get request.',
      type: 'GraphMethodException',
      code: 100,
    };
    jest.spyOn(global, 'fetch').mockResolvedValue({
      json: async () => ({ error: graphError }),
    } as any);
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      new InstagramStandaloneProvider().postAnalytics(
        'integration-1',
        'token',
        'media-1',
        0
      )
    ).resolves.toEqual([]);

    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('media media-1 (integration integration-1)'),
      JSON.stringify(graphError)
    );
  });
});
