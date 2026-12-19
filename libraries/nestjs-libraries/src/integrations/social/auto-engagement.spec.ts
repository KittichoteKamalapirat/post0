import { XProvider } from './x.provider';
import { ThreadsProvider } from './threads.provider';

jest.mock('@post0/helpers/utils/timer', () => ({ timer: jest.fn() }));

const account = { internalId: 'owner', token: 'test' } as any;
const fields = { likesAmount: '500', post: 'Thanks for reading' };

it('uses total X likes and only acts on the original post at the threshold', async () => {
  const v2 = {
    singleTweet: jest
      .fn()
      .mockResolvedValueOnce({ data: { public_metrics: { like_count: 499 } } })
      .mockResolvedValue({ data: { public_metrics: { like_count: 500 } } }),
    tweet: jest.fn(),
    retweet: jest.fn(),
  };
  const provider = Object.assign(new XProvider(), {
    getClient: async () => ({ v2 }),
  });
  expect(await provider.autoRepostPost(account, 'original', fields)).toBe(
    false
  );
  expect(v2.retweet).not.toHaveBeenCalled();
  expect(await provider.autoRepostPost(account, 'original', fields)).toBe(true);
  expect(v2.retweet).toHaveBeenCalledWith('owner', 'original');
  expect(await provider.autoPlugPost(account, 'original', fields)).toBe(true);
  expect(v2.tweet).toHaveBeenCalledWith(
    expect.objectContaining({
      reply: { in_reply_to_tweet_id: 'original' },
    })
  );
});

it('creates a Threads reply only once the original post reaches the threshold', async () => {
  const metrics = (value: number) =>
    Response.json({ data: [{ name: 'likes', values: [{ value }] }] });
  const insights = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(metrics(499))
    .mockResolvedValueOnce(metrics(500));
  try {
    const fetch = jest
      .fn()
      .mockResolvedValueOnce(Response.json({ id: 'reply' }))
      .mockResolvedValueOnce(Response.json({ id: 'published' }));
    const provider = Object.assign(new ThreadsProvider(), {
      fetch,
    });
    expect(await provider.autoPlugPost(account, 'original', fields)).toBe(
      false
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(await provider.autoPlugPost(account, 'original', fields)).toBe(true);
    expect(fetch.mock.calls[0][1].body.get('reply_to_id')).toBe('original');
    expect(fetch.mock.calls[1][0]).toContain(
      'threads_publish?creation_id=reply'
    );
  } finally {
    insights.mockRestore();
  }
});
