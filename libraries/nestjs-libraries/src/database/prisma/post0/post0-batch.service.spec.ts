import { Post0BatchRepository } from './post0-batch.repository';
import { BadRequestException, HttpException, ServiceUnavailableException } from '@nestjs/common';
import {
  Post0BatchService,
  POST0_MAX_DESTINATIONS_PER_BATCH,
} from './post0-batch.service';

jest.mock(
  '@post0/nestjs-libraries/database/prisma/posts/posts.service',
  () => ({
    PostsService: class {},
  })
);

describe('Post0BatchService.create', () => {
  const video = { id: 'media-1', path: 'https://media.post0.ai/video.mp4' };
  const destination = (integration: string, platform: string) => ({
    integration: { id: integration },
    value: [{ content: 'Hello', image: [video] }],
    settings: { __type: platform },
  });
  const batch = (posts: Array<ReturnType<typeof destination>>, type = 'now', date = '') => ({
    type,
    shortLink: false,
    tags: [],
    date,
    posts,
  });
  const nextWeek = () => new Date(Date.now() + 7 * 86_400_000).toISOString();

  const setup = ({ withinFreeQuota = true, hasActivePro = Promise.resolve(false) } = {}) => {
    const repository = {
      getByKey: jest.fn().mockResolvedValue(null),
      getAccount: jest.fn().mockResolvedValue(null),
      create: jest.fn(async (_org, _user, _key, _hash, body) => ({
        posts: body.posts.map((post: any, index: number) => ({
          id: `post-${index}`,
          integrationId: post.integration.id,
          state: 'QUEUE',
        })),
      })),
    };
    const access = {
      assertEnabled: jest.fn(),
      freeVideosPerMonth: jest.fn().mockReturnValue(5),
      freeVideosFor: jest.fn().mockResolvedValue(5),
      withinFreeQuota: jest.fn().mockResolvedValue(withinFreeQuota),
      hasActivePro: jest.fn(() => hasActivePro),
    };
    const posts = {
      mapTypeToPost: jest.fn(async (body) => body),
      startWorkflow: jest.fn().mockResolvedValue(undefined),
    };
    const service = new Post0BatchService(
      repository as any,
      access as any,
      posts as any
    );
    return { service, posts, repository, access };
  };

  it('posts one video to several accounts on the same platform', async () => {
    const { service, posts } = setup();
    const result = await service.create(
      'org-1',
      'user-1',
      'idempotency-key-1',
      batch([
        destination('tiktok-a', 'tiktok'),
        destination('tiktok-b', 'tiktok'),
        destination('youtube-a', 'youtube'),
      ]) as any
    );

    expect(result).toEqual([
      { postId: 'post-0', integration: 'tiktok-a' },
      { postId: 'post-1', integration: 'tiktok-b' },
      { postId: 'post-2', integration: 'youtube-a' },
    ]);
    expect(posts.startWorkflow).toHaveBeenCalledTimes(3);
    expect(posts.startWorkflow.mock.calls.map((call) => call[0])).toEqual([
      'tiktok',
      'tiktok',
      'youtube',
    ]);
  });

  it('accepts up to the destination limit and rejects one more', async () => {
    const { service } = setup();
    const many = (count: number) =>
      batch(
        Array.from({ length: count }, (_, index) =>
          destination(`tiktok-${index}`, 'tiktok')
        )
      ) as any;

    await expect(
      service.create(
        'org-1',
        'user-1',
        'idempotency-key-2',
        many(POST0_MAX_DESTINATIONS_PER_BATCH)
      )
    ).resolves.toHaveLength(POST0_MAX_DESTINATIONS_PER_BATCH);
    await expect(
      service.create(
        'org-1',
        'user-1',
        'idempotency-key-3',
        many(POST0_MAX_DESTINATIONS_PER_BATCH + 1)
      )
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects the same account twice in one batch', async () => {
    const { service } = setup();
    await expect(
      service.create(
        'org-1',
        'user-1',
        'idempotency-key-4',
        batch([
          destination('tiktok-a', 'tiktok'),
          destination('tiktok-a', 'tiktok'),
        ]) as any
      )
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects platforms Post0 does not support', async () => {
    const { service } = setup();
    await expect(
      service.create(
        'org-1',
        'user-1',
        'idempotency-key-5',
        batch([destination('discord-a', 'discord')]) as any
      )
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('lets a free user post now and schedule within the monthly quota', async () => {
    const { service, repository, access } = setup();
    await expect(
      service.create('org-1', 'user-1', 'idempotency-key-6',
        batch([destination('tiktok-a', 'tiktok')]) as any)
    ).resolves.toHaveLength(1);
    const date = nextWeek();
    await expect(
      service.create('org-1', 'user-1', 'idempotency-key-7',
        batch([destination('tiktok-a', 'tiktok')], 'schedule', date) as any)
    ).resolves.toHaveLength(1);

    expect(access.withinFreeQuota.mock.calls[1]).toEqual(['org-1', [new Date(date)]]);
    expect(access.hasActivePro).not.toHaveBeenCalled();
    expect(repository.create.mock.calls.map((call) => call.slice(5))).toEqual([
      [false, 5, undefined],
      [false, 5, undefined],
    ]);
  });

  it('keeps the cover exclusive to Pinterest in either channel order', async () => {
    const { service } = setup();
    const pin = destination('pin-a', 'pinterest');
    const other = destination('tt-a', 'tiktok');
    await expect(service.create('org', 'user', 'no-cover', batch([pin]) as any)).rejects.toThrow(/cover/);
    pin.value[0].image.push({ id: 'cover', path: '/cover.jpg' });
    for (const posts of [[pin, other], [other, pin]]) {
      await expect(service.create('org', 'user', 'video-pin', batch(posts) as any)).resolves.toHaveLength(2);
    }
    other.value[0].image.push({ id: 'cover', path: '/cover.jpg' });
    await expect(service.create('org', 'user', 'bad-cover', batch([other, pin]) as any)).rejects.toThrow();
  });

  it('allows a photo Pin after the monthly video allowance is exhausted', async () => {
    const { service, access } = setup({ withinFreeQuota: false });
    const pin = destination('pin-a', 'pinterest');
    pin.value[0].image = [{ id: 'photo', path: '/photo.jpg' }];
    await expect(service.create('org-1', 'user-1', 'photo-pin', batch([pin]) as any)).resolves.toHaveLength(1);
    expect(access.withinFreeQuota).not.toHaveBeenCalled();
    expect(access.hasActivePro).not.toHaveBeenCalled();
  });

  it('requires Pro once the monthly quota is used', async () => {
    const { service, repository } = setup({ withinFreeQuota: false });
    const error = await service
      .create('org-1', 'user-1', 'idempotency-key-8',
        batch([destination('tiktok-a', 'tiktok')]) as any)
      .catch((e) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect(error.getStatus()).toBe(402);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('lets Pro post past the monthly quota', async () => {
    const { service, repository, access } = setup({
      withinFreeQuota: false,
      hasActivePro: Promise.resolve(true),
    });
    await expect(
      service.create('org-1', 'user-1', 'idempotency-key-9',
        batch([destination('tiktok-a', 'tiktok')]) as any)
    ).resolves.toHaveLength(1);
    expect(access.hasActivePro).toHaveBeenCalledWith('org-1');
    expect(repository.create.mock.calls[0].slice(5)).toEqual([true, 5, undefined]);
  });

  it('fails when the quota is used and the subscription cannot be verified', async () => {
    const { service } = setup({
      withinFreeQuota: false,
      hasActivePro: Promise.reject(new ServiceUnavailableException()),
    });
    await expect(
      service.create('org-1', 'user-1', 'idempotency-key-10',
        batch([destination('tiktok-a', 'tiktok')]) as any)
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('Post0BatchService.dispatchDecision', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  const decide = (
    post0Batch: { usedFreeQuota: boolean; state: string },
    hasActivePro: (organizationId: string) => Promise<boolean>,
    method = 'POST0',
    freeSlot = post0Batch.usedFreeQuota
  ) => {
    process.env.POST0_ENABLED = 'true';
    const repository = {
      hasFreeSlot: jest.fn().mockResolvedValue(freeSlot),
      getPostContext: jest.fn().mockResolvedValue({
        organizationId: 'org-1',
        creationMethod: method,
        post0BatchId: method === 'POST0' ? 'native' : null,
        batchId: method === 'POST0' ? null : 'web',
        publishDate: new Date('2027-01-01T00:00:00Z'),
        post0Batch: method === 'POST0' ? { userId: 'user-1', ...post0Batch } : null,
      }),
    };
    const access = { enabled: () => true, hasActivePro: jest.fn(hasActivePro), freeVideosPerMonth: () => 5, freeVideosFor: async () => 5 };
    const service = new Post0BatchService(repository as any, access as any, {} as any);
    return service.dispatchDecision('post-1');
  };

  it('publishes a free quota batch without Pro, even when RevenueCat is down', async () => {
    await expect(
      decide({ usedFreeQuota: true, state: 'PENDING' }, () =>
        Promise.reject(new ServiceUnavailableException()))
    ).resolves.toBe('allowed');
  });

  it('requires Pro for a failed quota batch and for a batch past the quota', async () => {
    await expect(
      decide({ usedFreeQuota: true, state: 'FAILED' }, async () => false)
    ).resolves.toBe('inactive');
    await expect(
      decide({ usedFreeQuota: false, state: 'PENDING' }, async () => false)
    ).resolves.toBe('inactive');
    await expect(
      decide({ usedFreeQuota: false, state: 'PENDING' }, async id => id === 'org-1')
    ).resolves.toBe('allowed');
    await expect(
      decide({ usedFreeQuota: false, state: 'PENDING' }, () =>
        Promise.reject(new ServiceUnavailableException()))
    ).resolves.toBe('unavailable');
  });

  it.each(['WEB', 'MCP', 'POST0'])('checks current month reservations for %s after a move or expiry', async method => {
    const expired = jest.fn().mockResolvedValue(false);
    await expect(decide({ usedFreeQuota: false, state: 'PENDING' }, expired, method, true))
      .resolves.toBe('allowed');
    expect(expired).not.toHaveBeenCalled();
    await expect(decide({ usedFreeQuota: true, state: 'PENDING' }, expired, method, false))
      .resolves.toBe('inactive');
    expect(expired).toHaveBeenCalledWith('org-1');
  });

  it('counts partial and ambiguous failures, refunds safe failures and keeps published slots first', async () => {
    const video = (batchId: string, state = 'QUEUE', error?: string) => ({
      batchId, image: '[{"path":"clip.mp4"}]', state, error,
    });
    const safe = 'POST0_SAFE_FAILURE:rejected';
    const findMany = jest.fn().mockResolvedValue([
      video('failed', 'ERROR', safe),
      video('failed', 'ERROR', safe),
      video('partial', 'ERROR', safe),
      video('partial'),
      video('uncertain', 'ERROR', 'timeout'),
      { ...video('published', 'ERROR', safe), releaseId: 'posted-before-reply-failed' },
      { ...video('ios'), batchId: null, post0BatchId: 'native' },
    ]);
    const repo = new Post0BatchRepository({ post: { findMany } } as any);
    const date = new Date('2027-01-01T00:00:00Z');
    expect(await repo.countVideos('org-1', date)).toBe(4);
    expect(await repo.hasFreeSlot('org-1', date, 'published', 1)).toBe(true);
    expect(await repo.hasFreeSlot('org-1', date, 'partial', 1)).toBe(false);
    expect(await repo.hasFreeSlot('org-1', date, 'native', 4)).toBe(true);
    expect(await repo.hasFreeSlot('org-1', date, 'text', 0)).toBe(true);
    expect(findMany.mock.calls[0][0].where.publishDate).toEqual({
      gte: date, lt: new Date('2027-02-01T00:00:00Z'),
    });
  });
});
