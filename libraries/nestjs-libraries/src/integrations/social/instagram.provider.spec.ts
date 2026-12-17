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

describe('Instagram publication links', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('uses the published media ID for a Reel and tolerates a missing permalink', async () => {
    const provider = new InstagramProvider();
    const request = jest
      .spyOn(provider as any, 'fetch')
      .mockResolvedValueOnce(Response.json({ id: '891' }))
      .mockResolvedValueOnce(
        Response.json({ permalink: 'https://www.instagram.com/reel/xyz/' })
      )
      .mockResolvedValueOnce(Response.json({ id: '892' }))
      .mockResolvedValueOnce(Response.json({}));
    const publish = () =>
      provider.finalizePost(
        'token',
        {
          type: 'graph.instagram.com',
          postType: 'single',
          containers: ['123'],
        },
        { profile: 'creator', internalId: '321' } as any
      );
    expect(await publish()).toMatchObject({
      postId: '891',
      releaseURL: 'https://www.instagram.com/reel/xyz/',
    });
    expect(request.mock.calls[1][0]).toContain('/891?fields=permalink');
    expect(await publish()).toMatchObject({
      postId: '892',
      releaseURL: 'https://www.instagram.com/creator',
    });
  });

  it('retries only the permalink for an existing profile fallback', async () => {
    const request = jest
      .spyOn(InstagramProvider.prototype as any, 'fetch')
      .mockResolvedValueOnce(
        Response.json({ permalink: 'https://www.instagram.com/p/abc/' })
      );
    const provider = new InstagramStandaloneProvider();
    const result = await provider.resolveReleaseId(
      'token',
      '456',
      {} as any,
      {},
      'https://www.instagram.com/creator'
    );
    expect(result).toEqual({
      postId: '456',
      releaseURL: 'https://www.instagram.com/p/abc/',
    });
    expect(request.mock.calls[0][0]).toContain('graph.instagram.com/');
    expect(request).toHaveBeenCalledTimes(1);
  });
});
