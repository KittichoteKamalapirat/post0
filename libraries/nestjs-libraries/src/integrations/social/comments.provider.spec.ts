import { google } from 'googleapis';
import {
  BadBody,
  RefreshToken,
} from '@post0/nestjs-libraries/integrations/social.abstract';
import { FacebookProvider } from './facebook.provider';
import { InstagramProvider } from './instagram.provider';
import { ThreadsProvider } from './threads.provider';
import { YoutubeProvider } from './youtube.provider';

const env = process.env;
const at = (hour: number) => `2027-01-01T0${hour}:00:00+0000`;
const answer = (reply: (url: URL) => any) =>
  jest
    .spyOn(global, 'fetch')
    .mockImplementation(
      async (url) => new Response(JSON.stringify(reply(new URL(String(url)))))
    );

beforeEach(() => {
  process.env = {
    ...env,
    POST0_COMMENTS_ENABLED: 'true',
    FRONTEND_URL: 'https://post0.test',
  };
});
afterEach(() => {
  process.env = env;
  jest.restoreAllMocks();
});

describe('the permissions comments need', () => {
  const asked = async (provider: {
    generateAuthUrl: () => Promise<{ url: string }>;
  }) =>
    new URL((await provider.generateAuthUrl()).url).searchParams.get('scope');
  const cases = [
    [
      new FacebookProvider(),
      ['pages_read_user_content', 'pages_manage_engagement'],
    ],
    [new ThreadsProvider(), ['threads_read_replies']],
    [
      new YoutubeProvider(),
      ['https://www.googleapis.com/auth/youtube.force-ssl'],
    ],
  ] as const;

  it('are asked for only on a platform that is named', async () => {
    for (const [provider, scopes] of cases) {
      delete process.env.POST0_COMMENTS_PLATFORMS;
      expect(provider.commentsOpen()).toBe(false);
      const before = await asked(provider);

      process.env.POST0_COMMENTS_PLATFORMS = `other, ${provider.identifier}`;
      expect(provider.commentsOpen()).toBe(true);
      const open = await asked(provider);

      process.env.POST0_COMMENTS_ENABLED = 'false';
      expect(await asked(provider)).toBe(before);
      process.env.POST0_COMMENTS_ENABLED = 'true';

      for (const scope of scopes) {
        expect(before).not.toContain(scope);
        expect(open).toContain(scope);
        // a channel without them still connects
        expect(provider.scopes).not.toContain(scope);
      }
    }
  });

  it('leaves Instagram open without being named', () => {
    expect(new InstagramProvider().commentsOpen()).toBe(true);
  });
});

describe('Facebook comments', () => {
  it('reads the posts, their comments and the answers in one request', async () => {
    const request = answer(() => ({
      data: [
        { id: '9_1' },
        {
          id: '9_2',
          message: 'My serve',
          permalink_url: 'https://www.facebook.com/9/posts/2',
          comments: {
            data: [
              {
                id: '2_21',
                message: 'Nice!',
                from: { id: '5', name: 'Fan' },
                created_time: at(1),
                comments: {
                  data: [
                    {
                      id: '2_22',
                      message: 'Thanks',
                      from: { id: '9', name: 'My Page' },
                      created_time: at(2),
                    },
                  ],
                },
              },
              { id: '2_23', message: 'Hidden name', created_time: at(3) },
            ],
          },
        },
      ],
    }));
    const comments = await new FacebookProvider().getComments('token', '9');
    expect(comments).toMatchObject([
      {
        id: '2_21',
        author: 'Fan',
        own: false,
        post: {
          id: '9_2',
          text: 'My serve',
          url: 'https://www.facebook.com/9/posts/2',
        },
        replies: [{ id: '2_22', text: 'Thanks', own: true }],
      },
      { id: '2_23', author: '', own: false, replies: [] },
    ]);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('answers under the comment', async () => {
    const request = answer(() => ({ id: '2_30' }));
    await expect(
      new FacebookProvider().replyToComment('token', '2_21', 'Hi & bye')
    ).resolves.toMatchObject({ id: '2_30', text: 'Hi & bye', own: true });
    const [url, options] = request.mock.calls[0];
    expect(String(url)).toMatch(/\/2_21\/comments$/);
    expect(options!.method).toBe('POST');
    expect((options!.body as URLSearchParams).get('message')).toBe('Hi & bye');
  });

  it('does not take a missing permission for a token that ran out', async () => {
    answer(() => ({ error: { code: 10, message: 'permission' } }));
    await expect(
      new FacebookProvider().getComments('token', '9')
    ).rejects.toBeInstanceOf(BadBody);
  });

  it('does not call trouble at Meta a refusal', async () => {
    answer(() => ({ error: { code: 2, message: 'try later' } }));
    const reply = new FacebookProvider().replyToComment('token', '2_21', 'Hi');
    await expect(reply).rejects.toThrow('try later');
    await expect(reply).rejects.not.toBeInstanceOf(BadBody);
  });
});

describe('Threads comments', () => {
  const item = (id: string, parent: string, own = false) => ({
    id,
    text: `Words of ${id}`,
    username: own ? 'andy' : 'fan',
    timestamp: at(1),
    is_reply_owned_by_me: own,
    replied_to: { id: parent },
  });

  it('puts every answer under the first reply it belongs to', async () => {
    const request = answer(({ pathname }) =>
      pathname.endsWith('/me/threads')
        ? {
            data: [
              {
                id: 'p1',
                text: 'Post',
                permalink: 'https://t/p1',
                has_replies: true,
              },
              { id: 'p2', has_replies: false },
            ],
          }
        : {
            data: [
              item('deep', 'mine'),
              item('mine', 'a', true),
              item('a', 'p1'),
              item('thread2', 'thread1', true),
              item('thread1', 'p1', true),
              item('asks', 'thread2'),
              item('orphan', 'gone'),
            ],
          }
    );
    const comments = await new ThreadsProvider().getComments('token');
    expect(
      comments.map(({ id, replies }) => [id, replies.map((r) => r.id)]).sort()
    ).toEqual([
      ['a', ['deep', 'mine']],
      ['asks', []],
      ['orphan', []],
      ['thread1', ['thread2']],
    ]);
    expect(comments[0].post).toEqual({
      id: 'p1',
      text: 'Post',
      url: 'https://t/p1',
    });
    // a post nobody answered is not asked about
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('answers a reply and publishes it once', async () => {
    const request = answer(({ pathname }) =>
      pathname.endsWith('/c1')
        ? { status: 'FINISHED' }
        : { id: pathname.endsWith('_publish') ? 'new' : 'c1' }
    );
    await expect(
      new ThreadsProvider().replyToComment('token', 'a', 'Thanks')
    ).resolves.toMatchObject({ id: 'new', text: 'Thanks', own: true });
    const form = request.mock.calls[0][1]!.body as FormData;
    expect(form.get('reply_to_id')).toBe('a');
    expect(form.get('text')).toBe('Thanks');
    expect(
      request.mock.calls.filter(([url]) => String(url).includes('_publish'))
    ).toHaveLength(1);
  }, 10_000);
});

describe('YouTube comments', () => {
  const said = (id: string, channel: string) => ({
    id,
    snippet: {
      textDisplay: `Words of ${id}`,
      authorDisplayName: `@${channel}`,
      authorChannelId: { value: channel },
      publishedAt: at(1),
    },
  });
  const client = (over: any = {}) => {
    const made = {
      commentThreads: {
        list: jest.fn(async () => ({
          data: {
            items: [
              {
                id: 't1',
                snippet: {
                  videoId: 'v1',
                  totalReplyCount: 2,
                  topLevelComment: said('t1', 'fan'),
                },
                replies: { comments: [said('t1.1', 'fan')] },
              },
              {
                id: 't2',
                snippet: {
                  videoId: 'v1',
                  totalReplyCount: 0,
                  topLevelComment: said('t2', 'fan'),
                },
              },
            ],
          },
        })),
      },
      videos: {
        list: jest.fn(async () => ({
          data: { items: [{ id: 'v1', snippet: { title: 'My serve' } }] },
        })),
      },
      comments: {
        list: jest.fn(async () => ({
          data: { items: [said('t1.1', 'fan'), said('t1.2', 'me')] },
        })),
        insert: jest.fn(async () => ({ data: { id: 't1.3' } })),
      },
      ...over,
    };
    jest.spyOn(google, 'youtube').mockReturnValue(made as any);
    return made;
  };

  it('reads all the answers, and asks for more only where some are missing', async () => {
    const made = client();
    const comments = await new YoutubeProvider().getComments('token', 'me');
    expect(comments).toMatchObject([
      {
        id: 't1',
        own: false,
        author: '@fan',
        post: {
          id: 'v1',
          text: 'My serve',
          url: 'https://www.youtube.com/watch?v=v1',
        },
        replies: [
          { id: 't1.1', own: false },
          { id: 't1.2', own: true },
        ],
      },
      { id: 't2', replies: [] },
    ]);
    expect(made.comments.list).toHaveBeenCalledTimes(1);
    expect(made.videos.list).toHaveBeenCalledWith(
      expect.objectContaining({ id: ['v1'] }),
      expect.anything()
    );
  });

  it('answers under the comment', async () => {
    const made = client();
    await expect(
      new YoutubeProvider().replyToComment('token', 't1', 'Thanks')
    ).resolves.toMatchObject({ id: 't1.3', text: 'Thanks', own: true });
    expect(made.comments.insert).toHaveBeenCalledWith(
      {
        part: ['snippet'],
        requestBody: { snippet: { parentId: 't1', textOriginal: 'Thanks' } },
      },
      expect.anything()
    );
  });

  it('tells an old token, a refusal and no clear answer apart', async () => {
    const failing = (error: any) =>
      client({
        commentThreads: { list: jest.fn(async () => Promise.reject(error)) },
      });
    const read = () => new YoutubeProvider().getComments('token', 'me');
    failing({ response: { status: 401 } });
    await expect(read()).rejects.toBeInstanceOf(RefreshToken);
    failing({ response: { status: 403, data: { error: 'scope' } } });
    await expect(read()).rejects.toBeInstanceOf(BadBody);
    failing(new Error('timeout'));
    await expect(read()).rejects.toThrow('timeout');
  });
});
