import { BadRequestException } from '@nestjs/common';
import {
  Post0BatchService,
  POST0_MAX_DESTINATIONS_PER_BATCH,
} from './post0-batch.service';

// The real PostsService pulls in the whole posting stack; these tests pass a stub instead.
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
  const batch = (posts: Array<ReturnType<typeof destination>>) => ({
    type: 'now',
    shortLink: false,
    tags: [],
    date: '',
    posts,
  });

  const setup = () => {
    const repository = {
      getByKey: jest.fn().mockResolvedValue(null),
      getAccount: jest.fn().mockResolvedValue(null),
      getFreeClaim: jest.fn().mockResolvedValue(null),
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
      hasActivePro: jest.fn().mockResolvedValue(true),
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
    return { service, repository, posts };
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
    const { service, repository } = setup();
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
    expect(repository.create).toHaveBeenCalledTimes(1);
  });

  it('rejects the same account twice in one batch', async () => {
    const { service, repository } = setup();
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
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('rejects platforms Post0 does not support', async () => {
    const { service, repository } = setup();
    await expect(
      service.create(
        'org-1',
        'user-1',
        'idempotency-key-5',
        batch([destination('discord-a', 'discord')]) as any
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.create).not.toHaveBeenCalled();
  });
});
