import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { PrismaService } from '../prisma.service';
import { SharedDraftRepository } from './shared-draft.repository';
import { SharedDraftService } from './shared-draft.service';
import { DraftRow, sharedDraft, parseDraft } from './shared-draft';

const settings = {
  __type: 'threads',
  active_thread_finisher: false,
  thread_finisher: '<p>My custom closing reply</p>',
};

const row: DraftRow = {
  id: 'post',
  group: 'group',
  batchId: null,
  updatedAt: new Date(),
  content: '<p>QA Draft 2254 web edit</p>',
  image: '[]',
  settings: JSON.stringify(settings),
  integrationId: 'th',
  integration: { providerIdentifier: 'threads' },
  intervalInDays: null,
  post0BatchId: null,
  _count: { childrenPost: 0, tags: 0 },
};

test('Threads web caption stays editable and a native save preserves the disabled reply', async () => {
  const stored = { ...row };
  const tx = {
    post: {
      findMany: async () => [{ ...stored }],
      update: async ({ data }: { data: Partial<DraftRow> }) =>
        Object.assign(stored, data),
    },
    media: { findMany: async () => [] },
    integration: {
      findMany: async () => [{ id: 'th', providerIdentifier: 'threads' }],
    },
  };
  const db = {
    ...tx,
    $transaction: (fn: (client: typeof tx) => Promise<unknown>) => fn(tx),
  } as unknown as PrismaService;
  const service = new SharedDraftService(new SharedDraftRepository(db));
  const {
    drafts: [draft],
  } = await service.list('org');
  assert.equal(draft.editable, true);
  assert.equal(draft.text, 'QA Draft 2254 web edit');
  assert.deepEqual(draft.destinations[0].settings, {});
  const saved = await service.save('org', { ...draft, text: 'Back on iOS' });
  assert.equal(saved.editable, true);
  assert.equal(stored.content, '<p>Back on iOS</p>');
  assert.equal(stored.settings, row.settings);
  await assert.rejects(
    service.save('org', { ...draft, text: 'Stale' }),
    ConflictException
  );
});

test('Threads replies, unknown settings and unsupported native input stay protected', () => {
  for (const options of [
    { ...settings, active_thread_finisher: true },
    { ...settings, reply_control: 'followers' },
    { ...settings, thread_finisher: { text: 'reply' } },
    { thread_finisher: 'Missing switch' },
  ]) {
    assert.equal(
      sharedDraft([{ ...row, settings: JSON.stringify(options) }]).editable,
      false
    );
  }
  assert.equal(
    sharedDraft([{ ...row, _count: { childrenPost: 1, tags: 0 } }]).editable,
    false
  );
  const draft = sharedDraft([row]);
  assert.throws(
    () =>
      parseDraft({
        ...draft,
        destinations: [{ ...draft.destinations[0], settings }],
      }),
    BadRequestException
  );
});
