import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { CreatePostDto } from '@post0/nestjs-libraries/dtos/posts/create.post.dto';
import type { MediaDto } from '@post0/nestjs-libraries/dtos/media/media.dto';
import type { PostsService } from '../posts/posts.service';
import type { PrismaService } from '../prisma.service';
import { Post0AccessService } from './post0-access.service';
import { Post0BatchRepository } from './post0-batch.repository';
import { Post0BatchService } from './post0-batch.service';

jest.mock('../posts/posts.service', () => ({ PostsService: class {} }));

const cover = { id: 'cover', path: '/media/cover.jpg' };
const second = { id: 'second', path: '/media/second.jpeg' };
const movie = { id: 'movie', path: '/media/movie.mp4' };
const instagram = 'instagram-standalone';
const fullCarousel = Array.from({ length: 10 }, (_, i) => ({
  id: 'slide-' + i,
  path: '/media/slide-' + i + '.jpg',
}));

function destination(platform: string, image: MediaDto[]) {
  return {
    integration: { id: platform },
    settings: { __type: platform, post_type: 'post' },
    value: [{ content: 'Weekend', image }],
  };
}

function setup() {
  const saved: { image: string; integrationId: string }[] = [];
  const files = [
    ...[second, cover, movie, ...fullCarousel].map((media) => ({ ...media, organizationId: 'org', deletedAt: null })),
    { ...second, id: 'foreign', organizationId: 'other', deletedAt: null },
    { ...second, id: 'deleted', organizationId: 'org', deletedAt: new Date() },
  ];
  const db = {
    $transaction: (run: (tx: unknown) => unknown) => run(db),
    userOrganization: { findFirst: async () => ({ id: 'membership' }) },
    integration: { count: async ({ where }: { where: { id: { in: string[] } } }) =>
      where.id.in.filter(id => id !== 'paused').length },
    post0Account: { findUnique: async () => ({ payerUserId: 'other-member' }) },
    post0Batch: {
      findUnique: async (): Promise<null> => null,
      create: async () => ({ id: 'batch' }),
    },
    media: {
      findMany: async ({ where }: {
        where: { id: { in: string[] }; organizationId: string; deletedAt: null };
      }) => files.filter((file) =>
        file.organizationId === where.organizationId && file.deletedAt === where.deletedAt &&
        where.id.in.includes(file.id)
      ),
    },
    post: {
      findMany: async (): Promise<[]> => [],
      create: async ({ data }: { data: typeof saved[number] }) => {
        saved.push(data);
        return { ...data, id: 'post-' + data.integrationId };
      },
    },
  };
  const service = new Post0BatchService(
    new Post0BatchRepository(db as unknown as PrismaService),
    { withinFreeQuota: async () => true, freeVideosPerMonth: () => 5, freeVideosFor: async () => 5, assertEnabled: jest.fn(), hasActivePro: async (workspace: string) => workspace === 'org' } as unknown as Post0AccessService,
    {
      mapTypeToPost: async (body: CreatePostDto) => body,
      startWorkflow: jest.fn(),
    } as unknown as PostsService
  );
  const create = (...posts: ReturnType<typeof destination>[]) =>
    service.create('org', 'me', 'batch-key', {
      type: 'now', shortLink: false, tags: [], date: new Date().toISOString(), posts,
    } as unknown as CreatePostDto);
  return { create, saved };
}

describe('Post0 mobile batches', () => {
  it('stores the selected order on both channels regardless of database order', async () => {
    const { create, saved } = setup();
    await expect(create(
      destination(instagram, [cover, second]),
      destination('tiktok', [cover, second])
    )).resolves.toEqual([
      { postId: 'post-instagram-standalone', integration: instagram },
      { postId: 'post-tiktok', integration: 'tiktok' },
    ]);
    expect(saved.map((row) => JSON.parse(row.image))).toEqual([[cover, second], [cover, second]]);
  });

  it('rejects disconnected accounts at transaction time', async () => {
    const { create, saved } = setup();
    const disabled = { ...destination(instagram, [cover]), integration: { id: 'paused' } };
    await expect(create(disabled)).rejects.toBeInstanceOf(ForbiddenException);
    expect(saved).toHaveLength(0);
  });

  it('sends a video to all seven platforms', async () => {
    const { create, saved } = setup();
    const platforms = [instagram, 'tiktok', 'youtube', 'facebook', 'threads', 'linkedin', 'x'];
    await create(...platforms.map(platform => destination(platform, [movie])));
    expect(saved.map(post => post.integrationId)).toEqual(platforms);
  });

  it('shares four ordered photos across all photo destinations', async () => {
    const { create, saved } = setup();
    const slides = fullCarousel.slice(0, 4);
    const platforms = [instagram, 'tiktok', 'facebook', 'threads', 'linkedin', 'x'];
    await create(...platforms.map(platform => destination(platform, slides)));
    expect(saved.map(post => JSON.parse(post.image))).toEqual(platforms.map(() => slides));
  });

  it.each([
    ['x', '日'.repeat(141)],
    ['threads', 'ก'.repeat(167)],
  ])('uses the web caption counter for %s', async (platform, content) => {
    const { create, saved } = setup();
    const post = destination(platform, [movie]);
    post.value[0].content = content;
    await expect(create(post)).rejects.toThrow('Invalid caption length');
    expect(saved).toHaveLength(0);
  });

  it('counts a long X URL as a shortened link, ignoring paragraph tags', async () => {
    const { create } = setup();
    const post = destination('x', [movie]);
    post.value[0].content = '<p>' + 'a'.repeat(256) + ' https://example.com/' + 'b'.repeat(100) + '</p>';
    await expect(create(post)).resolves.toHaveLength(1);
  });

  it.each([
    { disclose: true, privacy_level: 'SELF_ONLY' },
    { brand_content_toggle: true, privacy_level: 'SELF_ONLY' },
    { creator_can_post: false, privacy_level: 'SELF_ONLY' },
    { privacy_level: '' },
  ])('rejects invalid direct TikTok settings before creating a batch', async settings => {
    const { create, saved } = setup();
    const post = destination('tiktok', [movie]);
    Object.assign(post.settings, settings, { content_posting_method: 'DIRECT_POST' });
    await expect(create(post)).rejects.toBeInstanceOf(BadRequestException);
    expect(saved).toHaveLength(0);
  });

  it('accepts ten ordered slides', async () => {
    const { create, saved } = setup();
    await create(destination(instagram, fullCarousel));
    expect(JSON.parse(saved[0].image)).toEqual(fullCarousel);
  });

  it('rejects a destination that overrides the publish mode to skip validation', async () => {
    const { create, saved } = setup();
    const invalid = { ...destination(instagram, [cover]), type: 'draft' };
    await expect(create(invalid)).rejects.toBeInstanceOf(BadRequestException);
    expect(saved).toHaveLength(0);
  });

  it.each([[instagram, cover], ['tiktok', second], ['youtube', movie]] as const)(
    'accepts a single supported file for %s', async (platform, file) => {
      const { create, saved } = setup();
      await create(destination(platform, [file]));
      expect(JSON.parse(saved[0].image)).toEqual([file]);
    }
  );

  it.each([
    [destination('youtube', [cover])],
    [destination('x', fullCarousel.slice(0, 5))],
    [destination('facebook', [cover]), destination('facebook', [cover])],
    [destination(instagram, [])],
    [destination(instagram, [cover, movie])],
    [destination(instagram, [cover, cover])],
    [destination('tiktok', [...fullCarousel, cover])],
    [destination(instagram, [cover, second]), destination('tiktok', [second, cover])],
    [destination(instagram, [cover, second]), destination('tiktok', [cover])],
  ])('rejects invalid media combinations %#', async (...posts) => {
    const { create, saved } = setup();
    await expect(create(...posts)).rejects.toBeInstanceOf(BadRequestException);
    expect(saved).toHaveLength(0);
  });

  it.each([
    { ...second, id: 'foreign' },
    { ...second, id: 'deleted' },
    { ...second, path: '/other.jpg' },
  ])('checks ownership and path on every slide %#', async (file) => {
    const { create, saved } = setup();
    await expect(create(destination(instagram, [cover, file]))).rejects.toBeInstanceOf(ForbiddenException);
    expect(saved).toHaveLength(0);
  });
});
