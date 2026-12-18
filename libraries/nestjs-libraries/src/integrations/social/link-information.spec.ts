import { getSsrfSafeDispatcher } from '@post0/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher';
import { InstagramStandaloneProvider } from './instagram.standalone.provider';
import { TiktokProvider } from './tiktok.provider';
import { YoutubeProvider } from './youtube.provider';
import { readPublicUrl } from './public-link';

type Route = Error | (() => Response);

// Answers every outbound request from `routes` (by exact address) and keeps
// what was asked, so a spec also shows what a lookup is allowed to reach
const fakeFetch = (routes: Record<string, Route>) => {
  const requests: { url: string; init: any }[] = [];
  jest.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    requests.push({ url, init });
    const route = routes[url];
    if (!route) {
      return new Response('not found', { status: 404 });
    }
    if (route instanceof Error) {
      throw route;
    }
    return route();
  });
  return requests;
};

const json =
  (value: unknown, status = 200) =>
  () =>
    new Response(JSON.stringify(value), {
      status,
      headers: { 'content-type': 'application/json' },
    });
const html =
  (body: string, status = 200) =>
  () =>
    new Response(body, { status, headers: { 'content-type': 'text/html' } });
const redirect = (to: string) => () =>
  new Response(null, { status: 302, headers: { location: to } });

const lookup = (
  provider: { linkInformation?(url: URL): Promise<unknown> },
  link: string
) => provider.linkInformation!(new URL(link));

afterEach(() => {
  jest.restoreAllMocks();
});

describe('every outbound lookup', () => {
  it('says who it is, never follows a redirect on its own and uses the SSRF guard', async () => {
    const requests = fakeFetch({});
    await lookup(new YoutubeProvider(), 'https://youtu.be/dQw4w9WgXcQ');

    expect(requests).toHaveLength(1);
    expect(requests[0].init.headers['user-agent']).toBe(
      'Post0LinkPreview/1.0 (+https://post0.ai)'
    );
    expect(requests[0].init.redirect).toBe('manual');
    expect(requests[0].init.dispatcher).toBe(getSsrfSafeDispatcher());
    expect(requests[0].init.signal).toBeInstanceOf(AbortSignal);
  });

  it('stops reading a response at the size cap', async () => {
    fakeFetch({
      'https://example.com/big': () => new Response('a'.repeat(5000)),
    });

    const response = await readPublicUrl('https://example.com/big', {
      signal: AbortSignal.timeout(1000),
      maxBytes: 100,
    });

    expect(response?.body).toHaveLength(100);
  });

  it('gives no response when the request fails', async () => {
    fakeFetch({ 'https://example.com/down': new Error('socket hang up') });

    await expect(
      readPublicUrl('https://example.com/down', {
        signal: AbortSignal.timeout(1000),
        maxBytes: 100,
      })
    ).resolves.toBeUndefined();
  });
});

describe('YoutubeProvider.linkInformation', () => {
  const provider = new YoutubeProvider();
  const oembed = (video: string) =>
    `https://www.youtube.com/oembed?url=${encodeURIComponent(
      video
    )}&format=json`;

  it.each([
    [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=PL1&si=x',
      'watch',
    ],
    ['https://youtube.com/watch?v=dQw4w9WgXcQ', 'watch'],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'watch'],
    ['https://music.youtube.com/watch?v=dQw4w9WgXcQ&feature=share', 'watch'],
    ['https://youtu.be/dQw4w9WgXcQ?si=tracking', 'watch'],
    ['https://www.youtube.com/live/dQw4w9WgXcQ?feature=share', 'watch'],
    ['http://www.youtube.com/watch?v=dQw4w9WgXcQ#t=1', 'watch'],
  ])('reads %s', async (link) => {
    fakeFetch({});
    await expect(lookup(provider, link)).resolves.toEqual({
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    });
  });

  it('gives a short the same link as the video', async () => {
    fakeFetch({});
    await expect(
      lookup(
        provider,
        'https://www.youtube.com/shorts/uO2yCibJr80?feature=share'
      )
    ).resolves.toEqual({ url: 'https://www.youtube.com/watch?v=uO2yCibJr80' });
  });

  it.each([
    'https://www.youtube.com/@YouTube',
    'https://www.youtube.com/channel/UC1234567890123456789012',
    'https://www.youtube.com/playlist?list=PL1',
    'https://www.youtube.com/watch',
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ/extra',
    'https://www.youtube.com/shorts',
    'https://www.youtube.com/shorts/dQw4w9WgXcQ/more',
    'https://youtu.be/',
    'https://youtu.be/dQw4w9WgXcQ/more',
    'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ',
    'https://notyoutube.com/watch?v=dQw4w9WgXcQ',
    'https://evil.com/youtube.com/watch?v=dQw4w9WgXcQ',
    'https://evil.com/?u=youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtube.com@evil.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com:8443/watch?v=dQw4w9WgXcQ',
    'https://user:pass@www.youtube.com/watch?v=dQw4w9WgXcQ',
    'ftp://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.tiktok.com/@user/video/7720388795207634207',
  ])('does not take %s for a video', async (link) => {
    const requests = fakeFetch({});
    await expect(lookup(provider, link)).resolves.toBeUndefined();
    expect(requests).toHaveLength(0);
  });

  it('adds title, author and a cover that does not expire from oEmbed', async () => {
    const video = 'https://www.youtube.com/watch?v=uO2yCibJr80';
    fakeFetch({
      [oembed(video)]: json({
        title: "idk @LillySingh you've been looking iconic",
        author_name: 'YouTube',
        thumbnail_url: 'https://i.ytimg.com/vi/uO2yCibJr80/hqdefault.jpg',
        html: '<iframe></iframe>',
      }),
    });

    await expect(lookup(provider, video)).resolves.toEqual({
      url: video,
      title: "idk @LillySingh you've been looking iconic",
      author: 'YouTube',
      cover: {
        url: 'https://i.ytimg.com/vi/uO2yCibJr80/hqdefault.jpg',
        expires: false,
      },
    });
  });

  it('drops a cover that is not on the YouTube image host', async () => {
    const video = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    fakeFetch({
      [oembed(video)]: json({
        title: 'A video',
        thumbnail_url: 'https://evil.com/i.ytimg.com/cover.jpg',
      }),
    });

    await expect(lookup(provider, video)).resolves.toEqual({
      url: video,
      title: 'A video',
      author: undefined,
      cover: undefined,
    });
  });

  it.each([
    ['a video that is private', json({ error: 'nope' }, 401)],
    ['a body that is not JSON', html('<html>consent</html>')],
    ['a failing request', new Error('socket hang up')],
    ['an aborted request', new DOMException('timed out', 'TimeoutError')],
  ] as [string, Route][])(
    'still gives the link after %s',
    async (_name, route) => {
      const video = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
      fakeFetch({ [oembed(video)]: route });

      await expect(lookup(provider, video)).resolves.toEqual({
        url: video,
        title: undefined,
        author: undefined,
        cover: undefined,
      });
    }
  );
});

describe('TiktokProvider.linkInformation', () => {
  const provider = new TiktokProvider();
  const post = 'https://www.tiktok.com/@tiktok/video/7720388795207634207';
  const oembed = (link: string) =>
    `https://www.tiktok.com/oembed?url=${encodeURIComponent(link)}`;

  it.each([
    [`${post}?is_from_webapp=1&sender_device=pc`, post],
    ['https://tiktok.com/@tiktok/video/7720388795207634207', post],
    ['https://m.tiktok.com/@tiktok/video/7720388795207634207/', post],
    [
      'https://www.tiktok.com/@some.user_1/photo/7720388795207634207?lang=en',
      'https://www.tiktok.com/@some.user_1/photo/7720388795207634207',
    ],
  ])('reads %s', async (link, canonical) => {
    fakeFetch({});
    await expect(lookup(provider, link)).resolves.toMatchObject({
      url: canonical,
    });
  });

  it.each([
    'https://www.tiktok.com/@tiktok',
    'https://www.tiktok.com/@tiktok/live',
    'https://www.tiktok.com/@tiktok/video/abc',
    'https://www.tiktok.com/tag/dance',
    'https://www.tiktok.com/@tiktok/video/7720388795207634207/more',
    'https://www.tiktok.com.evil.com/@tiktok/video/7720388795207634207',
    'https://nottiktok.com/@tiktok/video/7720388795207634207',
    'https://evil.com/www.tiktok.com/@tiktok/video/7720388795207634207',
    'https://www.tiktok.com:444/@tiktok/video/7720388795207634207',
    'https://vm.tiktok.com/',
    'https://vm.tiktok.com/ZM/extra/path',
    'https://evil.com/ZMabcdefg/',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  ])('does not take %s for a post', async (link) => {
    const requests = fakeFetch({});
    await expect(lookup(provider, link)).resolves.toBeUndefined();
    expect(requests).toHaveLength(0);
  });

  it('adds title, author and an expiring cover when oEmbed gives them', async () => {
    fakeFetch({
      [oembed(post)]: json({
        title: 'the ShenYengs had questions',
        author_name: 'TikTok',
        thumbnail_url:
          'https://p16-sign-va.tiktokcdn.com/obj/cover.jpeg?x-expires=1&x-signature=y',
      }),
    });

    await expect(lookup(provider, post)).resolves.toEqual({
      url: post,
      title: 'the ShenYengs had questions',
      author: 'TikTok',
      cover: {
        url: 'https://p16-sign-va.tiktokcdn.com/obj/cover.jpeg?x-expires=1&x-signature=y',
        expires: true,
      },
    });
  });

  it('takes the author from the handle when oEmbed has nothing', async () => {
    fakeFetch({
      [oembed(post)]: json({ type: 'video', html: '<iframe></iframe>' }),
    });

    await expect(lookup(provider, post)).resolves.toEqual({
      url: post,
      title: undefined,
      author: '@tiktok',
      cover: undefined,
    });
  });

  it('drops a cover that is not on a TikTok image host', async () => {
    fakeFetch({
      [oembed(post)]: json({
        thumbnail_url: 'https://tiktokcdn.com.evil.com/cover.jpeg',
      }),
    });

    await expect(lookup(provider, post)).resolves.toMatchObject({
      cover: undefined,
    });
  });

  describe('short links', () => {
    it('are followed to the post on TikTok', async () => {
      const requests = fakeFetch({
        'https://vm.tiktok.com/ZMabcdefg/': redirect(`${post}?_r=1&u_code=abc`),
        [`${post}?_r=1&u_code=abc`]: html('<html></html>'),
        [oembed(post)]: json({ title: 'Followed' }),
      });

      await expect(
        lookup(provider, 'https://vm.tiktok.com/ZMabcdefg/?utm=1')
      ).resolves.toMatchObject({ url: post, title: 'Followed' });
      expect(requests.map((r) => r.url)).toEqual([
        'https://vm.tiktok.com/ZMabcdefg/',
        `${post}?_r=1&u_code=abc`,
        oembed(post),
      ]);
    });

    it.each([
      ['https://vt.tiktok.com/ZSabcdefg'],
      ['https://www.tiktok.com/t/ZTabcdefg/'],
    ])('are followed from %s', async (short) => {
      fakeFetch({
        'https://vt.tiktok.com/ZSabcdefg/': redirect(post),
        'https://www.tiktok.com/t/ZTabcdefg/': redirect(post),
        [post]: html(''),
      });

      await expect(lookup(provider, short)).resolves.toMatchObject({
        url: post,
      });
    });

    it('are kept as they are when the redirect leaves TikTok', async () => {
      const requests = fakeFetch({
        'https://vm.tiktok.com/ZMabcdefg/': redirect(
          'https://evil.com/@tiktok/video/7720388795207634207'
        ),
      });

      await expect(
        lookup(provider, 'https://vm.tiktok.com/ZMabcdefg/')
      ).resolves.toEqual({ url: 'https://vm.tiktok.com/ZMabcdefg/' });
      expect(requests.map((r) => r.url)).toEqual([
        'https://vm.tiktok.com/ZMabcdefg/',
      ]);
    });

    it('are kept as they are when the redirect leads to a page that is no post', async () => {
      fakeFetch({
        'https://vm.tiktok.com/ZMabcdefg/': redirect(
          'https://www.tiktok.com/?_r=1'
        ),
      });

      await expect(
        lookup(provider, 'https://vm.tiktok.com/ZMabcdefg/')
      ).resolves.toEqual({ url: 'https://vm.tiktok.com/ZMabcdefg/' });
    });

    it('are kept as they are when the redirect goes to plain http', async () => {
      fakeFetch({
        'https://vm.tiktok.com/ZMabcdefg/': redirect(
          'http://www.tiktok.com/@tiktok/video/7720388795207634207'
        ),
      });

      await expect(
        lookup(provider, 'https://vm.tiktok.com/ZMabcdefg/')
      ).resolves.toEqual({ url: 'https://vm.tiktok.com/ZMabcdefg/' });
    });

    it('are kept as they are when the lookup fails or loops', async () => {
      fakeFetch({ 'https://vm.tiktok.com/ZMabcdefg/': new Error('reset') });
      await expect(
        lookup(provider, 'https://vm.tiktok.com/ZMabcdefg/')
      ).resolves.toEqual({ url: 'https://vm.tiktok.com/ZMabcdefg/' });

      fakeFetch({
        'https://vm.tiktok.com/ZMabcdefg/': redirect(
          'https://vm.tiktok.com/ZMabcdefg/'
        ),
      });
      await expect(
        lookup(provider, 'https://vm.tiktok.com/ZMabcdefg/')
      ).resolves.toEqual({ url: 'https://vm.tiktok.com/ZMabcdefg/' });
    });
  });
});

describe('InstagramStandaloneProvider.linkInformation', () => {
  const provider = new InstagramStandaloneProvider();
  const reel = 'https://www.instagram.com/p/DgnVN8gvDk7/';
  const page = (
    title: string,
    image = 'https://scontent.cdninstagram.com/v/t51/cover.jpg?a=1&amp;b=2'
  ) =>
    html(`<!DOCTYPE html><html><head>
      <meta property="og:type" content="article" />
      <meta property="og:title" content="${title}" />
      <meta property="og:image" content="${image}" />
      </head><body></body></html>`);

  it.each([
    ['https://www.instagram.com/reel/DgnVN8gvDk7/?igsh=abc', reel],
    ['https://instagram.com/reel/DgnVN8gvDk7', reel],
    ['https://www.instagram.com/reels/DgnVN8gvDk7/', reel],
    ['https://www.instagram.com/astro_anil/reel/DgnVN8gvDk7/', reel],
    [
      'https://www.instagram.com/p/DfdV-dGPQVX/',
      'https://www.instagram.com/p/DfdV-dGPQVX/',
    ],
    [
      'https://www.instagram.com/nasa/p/DfdV-dGPQVX/?img_index=2',
      'https://www.instagram.com/p/DfdV-dGPQVX/',
    ],
    [
      'https://www.instagram.com/tv/DfdSpM1PMVs',
      'https://www.instagram.com/p/DfdSpM1PMVs/',
    ],
  ])('reads %s', async (link, canonical) => {
    fakeFetch({});
    await expect(lookup(provider, link)).resolves.toEqual({ url: canonical });
  });

  it.each([
    'https://www.instagram.com/nasa/',
    'https://www.instagram.com/reels/',
    'https://www.instagram.com/reels/audio/123456789/',
    'https://www.instagram.com/explore/tags/space/',
    'https://www.instagram.com/stories/nasa/1234567890/',
    'https://www.instagram.com/reel/',
    'https://www.instagram.com/reel/abc/',
    'https://www.instagram.com/reel/DgnVN8gvDk7/extra/',
    'https://www.instagram.com.evil.com/reel/DgnVN8gvDk7/',
    'https://notinstagram.com/reel/DgnVN8gvDk7/',
    'https://evil.com/www.instagram.com/reel/DgnVN8gvDk7/',
    'https://www.instagram.com:444/reel/DgnVN8gvDk7/',
    'https://l.instagram.com/?u=https%3A%2F%2Fevil.com',
    'https://www.tiktok.com/@tiktok/video/7720388795207634207',
  ])('does not take %s for a post', async (link) => {
    const requests = fakeFetch({});
    await expect(lookup(provider, link)).resolves.toBeUndefined();
    expect(requests).toHaveLength(0);
  });

  it('reads the title, the author and a cover that expires from a public post', async () => {
    const requests = fakeFetch({
      [reel]: page(
        'Anil | Astronaut Space Doctor on Instagram: &quot;Your view from space today: looking down at the Rocky Mountains.&quot;'
      ),
    });

    await expect(lookup(provider, reel)).resolves.toEqual({
      url: reel,
      title: 'Your view from space today: looking down at the Rocky Mountains.',
      author: 'Anil | Astronaut Space Doctor',
      cover: {
        url: 'https://scontent.cdninstagram.com/v/t51/cover.jpg?a=1&b=2',
        expires: true,
      },
    });
    expect(requests).toHaveLength(1);
    expect(requests[0].init.headers.accept).toBe('text/html');
  });

  it('reads a caption with line breaks and quotes in it', async () => {
    fakeFetch({
      [reel]: page(
        'NASA on Instagram: &quot;An aurora\n\nfrom &quot;space&quot;&quot;'
      ),
    });

    await expect(lookup(provider, reel)).resolves.toMatchObject({
      title: 'An aurora from "space"',
      author: 'NASA',
    });
  });

  it('reads a post without a caption', async () => {
    fakeFetch({ [reel]: page('NASA on Instagram') });

    await expect(lookup(provider, reel)).resolves.toMatchObject({
      title: undefined,
      author: 'NASA',
    });
  });

  it('drops a cover that is not on an Instagram image host', async () => {
    fakeFetch({
      [reel]: page(
        'NASA on Instagram: &quot;Hi&quot;',
        'https://cdninstagram.com.evil.com/cover.jpg'
      ),
    });

    await expect(lookup(provider, reel)).resolves.toMatchObject({
      title: 'Hi',
      cover: undefined,
    });
  });

  it.each([
    ['the login page', page('Instagram')],
    ['a login page with its own title', page('Login • Instagram')],
    ['a page without tags', html('<html><head></head></html>')],
    ['an error', html('gone', 404)],
    ['a redirect', redirect('https://www.instagram.com/accounts/login/')],
    ['a failing request', new Error('socket hang up')],
  ] as [string, Route][])(
    'gives nothing but the link for %s, and does not look further',
    async (_name, route) => {
      const requests = fakeFetch({ [reel]: route });

      await expect(lookup(provider, reel)).resolves.toEqual({ url: reel });
      expect(requests).toHaveLength(1);
    }
  );

  describe('share links', () => {
    const share = 'https://www.instagram.com/share/reel/BAbc123xyz/';

    it('are followed to the post', async () => {
      const requests = fakeFetch({
        [share]: redirect(`${reel}?utm_source=ig_web_copy_link`),
        [`${reel}?utm_source=ig_web_copy_link`]: html(''),
        [reel]: page('NASA on Instagram: &quot;Hi&quot;'),
      });

      await expect(
        lookup(
          provider,
          'https://www.instagram.com/share/reel/BAbc123xyz?igsh=x'
        )
      ).resolves.toMatchObject({ url: reel, title: 'Hi' });
      expect(requests.map((r) => r.url)).toEqual([
        share,
        `${reel}?utm_source=ig_web_copy_link`,
        reel,
      ]);
    });

    it('are kept as they are when Instagram asks to log in first', async () => {
      const requests = fakeFetch({
        [share]: redirect(
          'https://www.instagram.com/accounts/login/?next=%2Freel%2FDgnVN8gvDk7%2F'
        ),
      });

      await expect(lookup(provider, share)).resolves.toEqual({ url: share });
      expect(requests).toHaveLength(1);
    });

    it('are kept as they are when the redirect leaves Instagram', async () => {
      const requests = fakeFetch({ [share]: redirect('https://evil.com/') });

      await expect(lookup(provider, share)).resolves.toEqual({ url: share });
      expect(requests).toHaveLength(1);
    });

    it('can come without a kind', async () => {
      fakeFetch({});
      await expect(
        lookup(provider, 'https://www.instagram.com/share/BAbc123xyz')
      ).resolves.toEqual({
        url: 'https://www.instagram.com/share/BAbc123xyz/',
      });
    });
  });
});
