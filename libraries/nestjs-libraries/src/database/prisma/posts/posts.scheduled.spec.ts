import 'reflect-metadata';
import assert from 'node:assert/strict';
jest.mock('@post0/helpers/utils/sanitize.post.content', () => ({
  sanitizePostContent: jest.fn((value: string) =>
    value === 'Hi<script>bad()</script>' ? 'Hi' : value
  ),
}));
import {
  BadRequestException,
  ConflictException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PostsService } from './posts.service';
import { PostsRepository } from './posts.repository';

const post = {
  id: 'post-id',
  integrationId: 'ig',
  content: 'Original',
  post0BatchId: 'batch',
  batchId: null,
  updatedAt: new Date(),
  integration: { providerIdentifier: 'instagram-standalone' },
  publishDate: new Date(Date.now() + 3600_000),
};
const version = post.updatedAt.toISOString();
const change = {
  action: 'save',
  content: 'New',
  version,
  publishTime: Date.now() + 7200_000,
};

function setup({
  providerIdentifier = post.integration.providerIdentifier,
  method = 'POST0',
  withinQuota = false,
  path = 'clip.mp4',
  active = true,
  stale = false,
  failStart = false,
} = {}) {
  const updates: any[] = [];
  const replacements: any[] = [];
  const cancellations: string[] = [];
  const repository = Object.assign(Object.create(PostsRepository.prototype), {
    saveTogether: (write: () => unknown) => write(),
    _post: {
      model: {
        post: {
          findFirst: async () => ({
            ...post,
            image: JSON.stringify([{ path }]),
            creationMethod: method,
            integration: { providerIdentifier },
          }),
          updateMany: async (args: unknown) => {
            updates.push(args);
            return { count: stale ? 0 : 1 };
          },
        },
      },
    },
  });
  const service = Object.assign(Object.create(PostsService.prototype), {
    _postRepository: repository,
    _post0Batches: { countVideos: async () => 1 },
    _post0Access: {
      enabled: () => true,
      freeVideosPerMonth: () => 5,
      freeVideosFor: async () => 5,
      withinFreeQuota: async (org: string, dates: Date[], exclude: string[]) =>
        withinQuota &&
        org === 'org' &&
        dates[0].getTime() === change.publishTime &&
        exclude.includes('batch'),
      hasActivePro: async (id: string) => active && id === 'org',
    },
    _temporalService: {
      client: {
        getRawClient: () => ({
          workflow: {
            start: async (name: string, options: unknown) => {
              if (failStart) throw new Error('offline');
              replacements.push({ name, options });
            },
          },
        }),
        getWorkflowHandle: (id: string) => ({
          terminate: () => cancellations.push(id),
        }),
      },
    },
  }) as PostsService;
  return {
    updates,
    replacements,
    cancellations,
    service,
    apply: (body: unknown) =>
      service.changeScheduledPost('org', 'user', post.id, body),
  };
}

test('rescheduling a destination keeps the batch and other providers intact', async () => {
  const { service, apply, updates, replacements } = setup();
  const detail = await service.getScheduledPost('org', 'user', post.id);
  assert.deepEqual(detail, {
    id: post.id,
    integrationId: 'ig',
    content: 'Original',

    version,
    publishTime: post.publishDate.getTime(),
  });
  assert.deepEqual(await apply(change), { id: post.id, action: 'save' });
  assert.equal(updates.length, 1);
  const { where, data } = updates[0];
  assert.equal(where.organizationId, 'org');
  assert.deepEqual(where.OR[0].post0Batch, {
    organizationId: 'org',
    userId: 'user',
    mode: 'schedule',
  });
  assert.equal(where.id, post.id);
  assert.equal(where.state, 'QUEUE');
  assert.equal(where.deletedAt, null);
  assert.equal(where.intervalInDays, null);
  assert.equal(where.updatedAt, post.updatedAt);
  assert.ok(where.publishDate.gt instanceof Date);
  assert.equal(data.content, 'New');
  assert.equal(data.publishDate.getTime(), change.publishTime);
  assert.equal(replacements[0].name, 'post0WorkflowV113');
  assert.equal(replacements[0].options.workflowId, 'post_post-id');
  assert.equal(
    replacements[0].options.workflowIdConflictPolicy,
    'TERMINATE_EXISTING'
  );
});

test('caption edit preserves timer, uses the sanitized value and never replaces media or settings', async () => {
  const { apply, updates, replacements } = setup();
  await apply({
    ...change,
    publishTime: post.publishDate.getTime(),
    content: 'Hi<script>bad()</script>',
  });
  assert.equal(updates[0].data.content, 'Hi');
  assert.deepEqual(Object.keys(updates[0].data).sort(), [
    'content',
    'publishDate',
    'updatedAt',
  ]);
  assert.equal(replacements.length, 0);
});

test('expired subscribers can cancel just their queued destination', async () => {
  const { apply, updates, cancellations } = setup({ active: false });
  await assert.rejects(
    apply(change),
    (e: HttpException) => e.getStatus() === 402
  );
  assert.equal(updates.length, 0);
  assert.deepEqual(await apply({ action: 'cancel', version }), {
    id: post.id,
    action: 'cancel',
  });
  assert.equal(updates[0].where.id, post.id);
  assert.deepEqual(Object.keys(updates[0].data), ['deletedAt']);
  assert.deepEqual(cancellations, ['post_post-id']);
});

test('bad requests and concurrent edits cannot trigger workflow operations', async () => {
  const { apply, updates, replacements, cancellations } = setup({
    stale: true,
  });
  await assert.rejects(
    apply({ ...change, version: 'stale' }),
    ConflictException
  );
  await assert.rejects(
    apply({ ...change, publishTime: Date.now() }),
    BadRequestException
  );
  await assert.rejects(
    apply({ ...change, content: ' '.repeat(10) }),
    BadRequestException
  );
  assert.equal(updates.length, 0);
  await assert.rejects(apply(change), ConflictException);
  await assert.rejects(apply({ action: 'cancel', version }), ConflictException);
  assert.deepEqual([replacements, cancellations], [[], []]);
});

test('a timer replacement failure reverts only our own version', async () => {
  const { apply, updates } = setup({ failStart: true });
  await assert.rejects(apply(change), ServiceUnavailableException);
  assert.equal(updates[1].where.updatedAt, updates[0].data.updatedAt);
  assert.deepEqual(updates[1].data, {
    content: post.content,
    publishDate: post.publishDate,
  });
});

test('scheduled edits use the selected platform caption limit', async () => {
  for (const [providerIdentifier, limit] of Object.entries({
    facebook: 63206,
    threads: 500,
    linkedin: 3000,
    x: 280,
  })) {
    const { apply, updates } = setup({ providerIdentifier });
    await apply({ ...change, content: 'a'.repeat(limit) });
    assert.ok(
      updates[0].where.integration.providerIdentifier.in.includes(
        providerIdentifier
      )
    );
    await assert.rejects(
      apply({ ...change, content: 'a'.repeat(limit + 1) }),
      BadRequestException
    );
    assert.equal(updates.length, 1);
  }
});

test('moving one web destination keeps web ownership and checks quota on dispatch', async () => {
  const { apply, updates, replacements } = setup({
    method: 'WEB',
    withinQuota: true,
    active: false,
  });
  await apply(change);
  assert.equal(replacements[0].name, 'post0WorkflowV113');
  const { where } = updates[0];
  assert.deepEqual(where.OR[1], {
    creationMethod: { in: ['WEB', 'MCP', 'API', 'CLI'] },
    post0BatchId: null,
  });
  assert.equal(where.submittedForOrderId, null);
  assert.deepEqual(where.childrenPost, { none: { deletedAt: null } });
  assert.equal(where.releaseId, null);
});

test('a post scheduled by an agent can be cancelled from the iPhone', async () => {
  const { apply, updates, cancellations } = setup({ method: 'MCP' });
  assert.deepEqual(await apply({ action: 'cancel', version }), {
    id: post.id,
    action: 'cancel',
  });
  assert.ok(
    updates[0].where.OR[1].creationMethod.in.includes('MCP')
  );
  assert.deepEqual(cancellations, ['post_post-id']);
});

test('photo edits do not consume monthly video slots', async () => {
  const { apply, replacements } = setup({ path: 'kitchen.jpg', active: false });
  await apply(change);
  assert.equal(replacements.length, 1);
});
