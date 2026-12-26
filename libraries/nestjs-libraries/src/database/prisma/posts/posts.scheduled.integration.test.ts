import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { ConflictException, HttpException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { Post0BatchRepository } from '../post0/post0-batch.repository';
import { Post0AccessService } from '../post0/post0-access.service';
import { PostsRepository } from './posts.repository';
import { PostsService } from './posts.service';

const testUrl = process.env.POST0_DRAFT_TEST_DATABASE_URL;
test(
  'a workspace schedule is editable across web and iOS without losing newer changes',
  { skip: !testUrl },
  async (t) => {
    assert.ok(['localhost', '127.0.0.1'].includes(new URL(testUrl!).hostname));
    assert.equal(process.env.DATABASE_URL, testUrl);
    const db = new PrismaService();
    t.after(() => db.$disconnect());
    const repository = Object.assign(Object.create(PostsRepository.prototype), {
      _post: { model: db },
      transactions: { model: db },
    }) as PostsRepository;
    const batches = new Post0BatchRepository(db);
    const access = Object.assign(Object.create(Post0AccessService.prototype), {
      batches,
      enabled: () => true,
      freeVideosPerMonth: () => 1,
      freeVideosFor: async () => 1,
      hasActivePro: async () => false,
    });
    const service = Object.assign(Object.create(PostsService.prototype), {
      _postRepository: repository,
      _post0Access: access,
      _post0Batches: batches,
      _integrationManager: { getSocialIntegration: () => ({}) },
      detachStaleAnchors: async () => undefined,
      startWorkflow: async () => undefined,
      _temporalService: {
        client: {
          getRawClient: () => ({ workflow: { start: async () => undefined } }),
          getWorkflowHandle: () => undefined,
        },
      },
    }) as PostsService;
    const organizationId = (
      await db.organization.create({ data: { name: 'Schedule test' } })
    ).id;
    const integrationId = (
      await db.integration.create({
        data: {
          organizationId,
          internalId: randomUUID(),
          name: 'Test',
          providerIdentifier: 'threads',
          type: 'social',
          token: 'fixture',
        },
      })
    ).id;
    const date = new Date(Date.now() + 3600_000).toISOString();
    const destination = (id?: string, expectedUpdatedAt?: string) => ({
      integration: { id: integrationId },
      settings: { __type: 'threads' },
      value: [
        {
          id,
          expectedUpdatedAt,
          content: 'Original',
          image: [{ path: '/clip.mp4' }],
        },
      ],
    });
    const save = (...posts: ReturnType<typeof destination>[]) =>
      service.createPost(
        organizationId,
        {
          type: 'schedule',
          date,
          tags: [],
          shortLink: false,
          posts,
        } as any,
        'WEB',
        false,
        'editor'
      );
    const [{ postId }] = await save(destination());
    await assert.rejects(
      save(destination()),
      (error: HttpException) => error.getStatus() === 402
    );
    const list = await service.getPostsList(
      organizationId,
      { state: 'scheduled' } as any,
      'editor'
    );
    assert.equal(list.p[0].canEditSchedule, true);
    assert.equal(list.p[0].mediaPath, '/clip.mp4');
    assert.equal(
      await repository.getScheduledPost('other', 'editor', postId),
      null
    );
    const { version, publishTime } = await service.getScheduledPost(
      organizationId,
      'editor',
      postId
    );
    await service.changeScheduledPost(organizationId, 'editor', postId, {
      action: 'save',
      version,
      publishTime,
      content: 'Edited on iPhone',
    });
    await assert.rejects(save(destination(postId, version)), ConflictException);
    assert.equal(
      (await db.post.findUniqueOrThrow({ where: { id: postId } })).content,
      'Edited on iPhone'
    );
    const current = await service.getScheduledPost(
      organizationId,
      'editor',
      postId
    );
    await save(destination(postId, current.version));
    await assert.rejects(
      service.changeScheduledPost(organizationId, 'editor', postId, {
        action: 'cancel',
        version: current.version,
      }),
      ConflictException
    );
    await db.post.update({
      where: { id: postId },
      data: { intervalInDays: 1 },
    });
    assert.equal(
      await repository.getScheduledPost(organizationId, 'editor', postId),
      null
    );
    await db.post.update({
      where: { id: postId },
      data: { intervalInDays: null },
    });
    const edited = await service.getScheduledPost(
      organizationId,
      'editor',
      postId
    );
    await service.changeScheduledPost(organizationId, 'editor', postId, {
      action: 'cancel',
      version: edited.version,
    });
    assert.equal(
      await repository.getScheduledPost(organizationId, 'editor', postId),
      null
    );
  }
);
