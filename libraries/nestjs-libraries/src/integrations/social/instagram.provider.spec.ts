import {
  AnalyticsUnavailable,
  RefreshToken,
} from '@post0/nestjs-libraries/integrations/social.abstract';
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

describe('Instagram comments', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });
  const answer = (body: any) =>
    jest
      .spyOn(global, 'fetch')
      .mockImplementation(async () => new Response(JSON.stringify(body)));

  it('reads the posts, their comments and the answers in one request', async () => {
    const request = answer({
      username: 'andy',
      media: {
        data: [
          { id: '1', permalink: 'https://www.instagram.com/p/1/' },
          {
            id: '2',
            caption: 'My serve',
            permalink: 'https://www.instagram.com/p/2/',
            comments: {
              data: [
                {
                  id: '21',
                  text: 'Nice!',
                  username: 'fan',
                  timestamp: '2027-01-01T01:00:00+0000',
                  replies: {
                    data: [
                      {
                        id: '22',
                        text: 'Thanks',
                        user: { id: '9' },
                        timestamp: '2027-01-01T02:00:00+0000',
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    });
    await expect(
      new InstagramStandaloneProvider().getComments('token', 'account-1')
    ).resolves.toEqual([
      {
        id: '21',
        text: 'Nice!',
        author: 'fan',
        own: false,
        createdAt: '2027-01-01T01:00:00+0000',
        post: {
          id: '2',
          text: 'My serve',
          url: 'https://www.instagram.com/p/2/',
        },
        replies: [
          {
            id: '22',
            text: 'Thanks',
            author: '',
            own: true,
            createdAt: '2027-01-01T02:00:00+0000',
          },
        ],
      },
    ]);
    expect(request).toHaveBeenCalledTimes(1);
    const url = new URL(String(request.mock.calls[0][0]));
    expect(url.host).toBe('graph.instagram.com');
    expect(url.pathname).toMatch(/\/account-1$/);
  });

  it('answers a comment with the page token only', async () => {
    const request = answer({ id: '30' });
    await expect(
      new InstagramProvider().replyToComment('page___user', '21', 'Thanks & bye')
    ).resolves.toMatchObject({ id: '30', text: 'Thanks & bye', own: true });
    const [url, options] = request.mock.calls[0];
    expect(String(url)).toMatch(
      /^https:\/\/graph\.facebook\.com\/v[\d.]+\/21\/replies$/
    );
    expect(options!.method).toBe('POST');
    expect(Object.fromEntries(options!.body as URLSearchParams)).toEqual({
      message: 'Thanks & bye',
      access_token: 'page',
    });
  });

  it('asks for a new token only when the old one is refused', async () => {
    answer({ error: { code: 190, message: 'expired' } });
    await expect(
      new InstagramProvider().getComments('t', '1')
    ).rejects.toBeInstanceOf(RefreshToken);
    answer({ error: { code: 100, error_user_msg: 'Comment was deleted' } });
    await expect(
      new InstagramProvider().replyToComment('t', '1', 'Hi')
    ).rejects.toMatchObject({ message: 'Comment was deleted' });
  });
});
