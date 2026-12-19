import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { PostsRepository } from '../posts/posts.repository';
import { PostsService } from '../posts/posts.service';
import { Post0BatchRepository } from './post0-batch.repository';
import { SharedDraftRepository } from './shared-draft.repository';
import { SharedDraftService } from './shared-draft.service';
import {
  calendarMedia,
  draftHTML,
  parseDraft,
  sharedDraft,
  DraftRow,
} from './shared-draft';

const ig = {
  integrationId: 'ig',
  provider: 'instagram-standalone',
  settings: { post_type: 'post' },
};
const draft = {
  id: randomUUID(),
  text: 'Saturday practice',
  media: [],
  destinations: [ig],
};

test('draft input rejects invalid destination, duplicate channels, mixed media and empty text-only posts', () => {
  for (const bad of [
    { destinations: [] },
    { destinations: [ig, ig] },
    { destinations: [{ ...ig, provider: 'pinterest' }] },
    { text: ' ' },
    {
      media: [
        { id: 'one', path: '/a.mp4' },
        { id: 'two', path: '/b.jpg' },
      ],
    },
    { destinations: [{ ...ig, settings: { post_type: 'story' } }] },
    { version: 'stale' },
  ])
    assert.throws(() => parseDraft({ ...draft, ...bad }), BadRequestException);
  assert.equal(parseDraft(draft).text, draft.text);
});

test('ten accounts including repeated providers and TikTok inbox drafts round-trip', () => {
  const destinations = [
    ig,
    ...['ig2', 'ig3', 'ig4'].map(integrationId => ({ ...ig, integrationId })),
    { integrationId: 'tt', provider: 'tiktok', settings: { content_posting_method: 'UPLOAD', autoAddMusic: 'yes' } },
    { integrationId: 'yt', provider: 'youtube', settings: {} },
    { integrationId: 'fb', provider: 'facebook', settings: ig.settings },
    { integrationId: 'th', provider: 'threads', settings: {} },
    {
      integrationId: 'li',
      provider: 'linkedin',
      settings: { post_as_images_carousel: false },
    },
    {
      integrationId: 'x',
      provider: 'x',
      settings: { who_can_reply_post: 'everyone' },
    },
  ];
  assert.throws(() => parseDraft({
    ...draft, destinations: [...destinations, { ...ig, integrationId: 'ig5' }],
  }), BadRequestException);
  const parsed = parseDraft({ ...draft, destinations });
  assert.deepEqual(parsed.destinations, destinations);
  const rows = parsed.destinations.map(
    ({ integrationId, provider, settings }) => ({
      id: integrationId,
      batchId: parsed.id,
      group: integrationId,
      updatedAt: new Date(),
      content: parsed.text,
      settings: JSON.stringify({ __type: provider, ...settings }),
      image: '[]',
      integrationId,
      integration: { providerIdentifier: provider },
      intervalInDays: null,
      post0BatchId: null,
      _count: { childrenPost: 0, tags: 0 },
    })
  );
  const saved = sharedDraft(rows);
  assert.equal(saved.editable, true);
  assert.deepEqual(saved.destinations, destinations);
});

test('calendar exposes only first media path, thumbnail and count', () => {
  assert.deepEqual(
    calendarMedia('[{"path":"/v.mp4","thumbnail":"/v.jpg","id":"a"}]'),
    {
      thumbnailPath: '/v.jpg',
      mediaPath: '/v.mp4',
      mediaCount: 1,
    }
  );
  assert.equal(calendarMedia('invalid').mediaCount, 0);
});

test('Pinterest drafts preserve board IDs without rounding', () => {
  const settings = { board: '987654321098765432', title: 'Recipe', link: 'https://example.com' };
  const pin = { integrationId: 'pin', provider: 'pinterest', settings };
  assert.deepEqual(parseDraft({ ...draft, destinations: [pin] }).destinations, [pin]);
});

test('unsupported drafts stay visible but cannot be edited or silently truncated', () => {
  const root: DraftRow = {
    id: 'a',
    batchId: null,
    group: 'web',
    updatedAt: new Date(),
    content: 'Trip',
    settings: '{}',
    image: '[]',
    integrationId: 'ig',
    integration: { providerIdentifier: 'instagram-standalone' },
    intervalInDays: null,
    post0BatchId: null,
    _count: { childrenPost: 0, tags: 0 },
  };
  assert.equal(sharedDraft([root]).editable, true);
  const caption = 'Fish & Chips <3\n<example>';
  const html = draftHTML(caption);
  assert.equal(html, '<p>Fish &amp; Chips &lt;3<br>&lt;example&gt;</p>');
  assert.equal(sharedDraft([{ ...root, content: html }]).text, caption);
  assert.equal(sharedDraft([{ ...root, content: '<p>One</p><p>Two<br>Three</p>' }]).text, 'One\nTwo\nThree');
  assert.equal(sharedDraft([{ ...root, content: '<p><strong>Rich</strong></p>' }]).editable, false);
  for (const change of [
    { image: 'broken' },
    { image: '[{"id":"1","path":"/photo.jpg","crop":{"x":2}}]' },
    { image: '[{"id":"1","path":"/video.mp4","cover":"custom.jpg"}]' },
    { image: '[{"id":"1","path":"/video.mp4","thumbnail":"custom.jpg"}]' },
    { image: '[{"id":"1","path":"/photo.jpg","alt":"A lighthouse"}]' },
    { image: '[{"id":"1","path":"/video.mp4","thumbnailTimestamp":500}]' },
    { settings: '{"post_type":"story"}' },
    { integration: { providerIdentifier: 'pinterest' }, settings: '{"board":"invalid"}' },
    {
      integration: { providerIdentifier: 'x' },
      settings: '{"who_can_reply_post":"verified"}',
    },
    {
      integration: { providerIdentifier: 'x' },
      settings: '{"paid_partnership":true}',
    },
    {
      integration: { providerIdentifier: 'linkedin' },
      settings: '{"post_as_images_carousel":true}',
    },
    {
      integration: { providerIdentifier: 'facebook' },
      settings: '{"post_type":"story"}',
    },
    { _count: { childrenPost: 1, tags: 0 } },
    { intervalInDays: 2 },
    { post0BatchId: 'active' },
  ]) {
    const value = sharedDraft([{ ...root, ...change }]);
    assert.equal(value.editable, false);
    assert.equal(value.text, 'Trip');
  }
});

// Run against a disposable database with schema.prisma applied. Never use the application's DATABASE_URL.
const testUrl = process.env.POST0_DRAFT_TEST_DATABASE_URL;
test(
  'shared drafts round-trip through the web repository, reject stale edits and convert atomically',
  { skip: !testUrl },
  async (t) => {
    assert.ok(['127.0.0.1', 'localhost'].includes(new URL(testUrl!).hostname));
    const db = new PrismaService();
    // PrismaService uses DATABASE_URL, so the invocation must explicitly select the isolated database.
    assert.equal(process.env.DATABASE_URL, testUrl);
    t.after(async () => {
      await db.$disconnect();
    });
    const draftService = new SharedDraftService(new SharedDraftRepository(db));
    const org = (await db.organization.create({ data: { name: 'Draft test' } }))
      .id;
    const other = (await db.organization.create({ data: { name: 'Other' } }))
      .id;
    const user = await db.user.create({
      data: {
        email: randomUUID() + '@example.invalid',
        timezone: 0,
        organizations: { create: { organizationId: org } },
      },
    });
    const channels = await Promise.all(
      ['instagram-standalone', 'tiktok'].map((providerIdentifier) =>
        db.integration.create({
          data: {
            organizationId: org,
            internalId: randomUUID(),
            name: 'Test',
            providerIdentifier,
            type: 'social',
            token: 'fixture',
          },
        })
      )
    );
    const media = await Promise.all(
      ['a', 'b'].map((name) =>
        db.media.create({
          data: { name, path: '/media/' + name + '.jpg', organizationId: org },
          select: { id: true, path: true },
        })
      )
    );
    const input = {
      ...draft,
      id: randomUUID(),
      media,
      destinations: channels.map((c) => ({
        integrationId: c.id,
        provider: c.providerIdentifier,
        settings:
          c.providerIdentifier === 'tiktok'
            ? { privacy_level: 'SELF_ONLY' }
            : ig.settings,
      })),
    };
    const saved = await draftService.save(org, input);
    assert.equal((await draftService.save(org, input)).version, saved.version);
    assert.deepEqual(await draftService.list(org), { drafts: [saved] });
    assert.deepEqual(await draftService.list(other), { drafts: [] });
    await assert.rejects(draftService.save(other, input), ForbiddenException);
    await assert.rejects(
      draftService.save(org, {
        ...input,
        id: randomUUID(),
        media: [{ ...media[0], path: '/different.jpg' }],
      }),
      ForbiddenException
    );
    const repo = Object.assign(Object.create(PostsRepository.prototype), {
      _post: { model: db },
      _tagsPosts: { model: db },
    }) as PostsRepository;
    const web = await repo.getPostsList(org, { state: 'draft' } as any);
    assert.equal(web.total, 2);
    assert.equal(new Set(web.posts.map((p) => p.group)).size, 2);
    const first = web.posts[0];
    const original = await repo.getPostsByGroup(org, first.group);
    assert.equal(original.length, 1);
    assert.deepEqual(
      JSON.parse(original[0].image!).map((f: { id: string }) => f.id),
      media.map((m) => m.id)
    );
    const service = Object.assign(Object.create(PostsService.prototype), {
      _postRepository: repo,
    }) as PostsService;
    const calendar = await service.getPostsMinified(org, {
      startDate: '2020-01-01',
      endDate: '2100-01-01',
    } as any);
    assert.equal(calendar.p[0].mediaPath, media[0].path);
    assert.equal(calendar.p[0].mediaCount, 2);
    await repo.createOrUpdatePost(
      'draft',
      org,
      new Date().toISOString(),
      {
        integration: { id: first.integration.id },
        group: first.group,
        settings: JSON.parse(original[0].settings!),
        value: [
          { id: first.id, content: 'Edited on web', image: media, delay: 0 },
        ],
      } as any,
      [],
      'WEB'
    );
    const [changed] = (await draftService.list(org)).drafts;
    // A per-destination web caption cannot be flattened by the native editor.
    assert.equal(changed.id, saved.id);
    assert.equal(changed.editable, false);
    await assert.rejects(
      draftService.delete(org, saved.id, saved.version),
      ConflictException
    );
    await assert.rejects(
      draftService.save(org, { ...input, version: saved.version, text: 'Lost edit' }),
      ConflictException
    );
    // Removing one destination on web leaves the remaining draft editable.
    await repo.deletePost(org, (await repo.getPostsList(org, { state: 'draft' } as any)).posts.find(row => row.id === first.id)!.group);
    const [remaining] = (await draftService.list(org)).drafts;
    assert.equal(remaining.destinations.length, 1);
    assert.equal(remaining.editable, true);
    const batches = new Post0BatchRepository(db);
    const publish = (version: string, key: string, channel: string) =>
      batches.create(
        org,
        user.id,
        key,
        'hash',
        {
          type: 'now',
          posts: [
            {
              integration: { id: channel },
              value: [{ content: remaining.text, image: media }],
              settings: {},
            },
          ],
        } as any,
        true,
        5,
        { id: remaining.id, version }
      );
    const channel = remaining.destinations[0].integrationId;
    await assert.rejects(
      publish(saved.version, randomUUID(), channel),
      ConflictException
    );
    await assert.rejects(
      publish(remaining.version, randomUUID(), 'nonexistent')
    );
    assert.deepEqual((await draftService.list(org)).drafts, [remaining]);
    const key = randomUUID();
    const result = await publish(remaining.version, key, channel);
    assert.equal(result.posts[0].state, 'QUEUE');
    assert.equal(
      (await publish(remaining.version, key, channel)).id,
      result.id
    );
    assert.deepEqual(await draftService.list(org), { drafts: [] });
    assert.equal(await batches.countVideos(org, new Date()), 0, 'photos never consume video quota');
    const clip = await db.media.create({
      data: { name: 'clip', path: '/media/clip.mp4', organizationId: org },
      select: { id: true, path: true },
    });
    const schedule = (date: string, file = clip) => batches.create(
      org, user.id, randomUUID(), 'hash',
      {
        type: 'schedule', date,
        posts: channels.map(({ id }) => ({
          integration: { id }, settings: {}, value: [{ content: 'Post', image: [file] }],
        })),
      } as any,
      false,
      5
    );
    const monthEnd = '2031-11-30T23:59:59Z';
    for (let n = 1; n <= 5; n++) {
      await schedule(monthEnd);
      assert.equal(await batches.countVideos(org, new Date(monthEnd)), n);
    }
    await assert.rejects(schedule(monthEnd), { status: 402 });
    await schedule(monthEnd, media[0]);
    assert.equal(await batches.countVideos(org, new Date(monthEnd)), 5);
    const nextMonth = '2031-12-01T00:00:00Z';
    await schedule(nextMonth);
    assert.equal(await batches.countVideos(org, new Date(nextMonth)), 1);
    assert.equal(await batches.countVideos(other, new Date(nextMonth)), 0);
    const mcp = await repo.createOrUpdatePost(
      'draft',
      org,
      '2020-01-01T00:00:00Z',
      {
        integration: { id: channels[0].id },
        settings: ig.settings,
        value: [{ content: 'From MCP', image: media, delay: 0 }],
      } as any,
      [],
      'MCP'
    );
    const [imported] = (await draftService.list(org)).drafts;
    assert.equal(imported.id, mcp.posts[0].group);
    assert.equal(imported.text, 'From MCP');
    assert.equal(imported.editable, true);
    assert.equal(
      (await repo.getPostsList(org, { state: 'draft' } as any)).total,
      1
    );
  }
);
