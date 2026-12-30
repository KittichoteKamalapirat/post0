import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaRepository, PrismaService } from '../prisma.service';
import { HookScoreRepository } from './hook.score.repository';

// Use a disposable, migrated local DB only. Never use the application's DB by default.
const url = process.env.POST0_WORKSPACE_TEST_URL;
const integration =
  url && new URL(url).hostname === '127.0.0.1' ? describe : describe.skip;

integration('scored lines in PostgreSQL', () => {
  let db: PrismaService;
  let scores: HookScoreRepository;
  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url }) as PrismaService;
    scores = new HookScoreRepository(
      new PrismaRepository<'hookScore'>(db),
      new PrismaRepository<'hookScorePosts'>(db),
      new PrismaRepository<'post'>(db)
    );
  });
  afterAll(async () => {
    await db.$disconnect();
  });

  const workspace = async () => {
    const { id } = await db.organization.create({ data: { name: 'Scores' } });
    const channel = await db.integration.create({
      data: {
        internalId: randomUUID(),
        organizationId: id,
        name: 'Channel',
        providerIdentifier: 'tiktok',
        type: 'social',
        token: 'token',
      },
    });
    const post = (publishDate: Date, state: 'QUEUE' | 'DRAFT' = 'QUEUE') =>
      db.post.create({
        data: {
          organizationId: id,
          integrationId: channel.id,
          publishDate,
          state,
          content: '<p>Words</p>',
          group: randomUUID(),
        },
      });
    return { id, channel: channel.id, post };
  };
  const line = (words: string) => ({
    line: words,
    score: 70,
    kind: 'question' as const,
  });

  it('keeps a score with the posts of its own workspace only', async () => {
    const mine = await workspace();
    const other = await workspace();
    const [score, copied] = await scores.create(mine.id, [
      line('Linked'),
      line('Copied'),
    ]);
    const post = await mine.post(new Date('2026-12-30'));
    const foreign = await other.post(new Date('2026-12-30'));

    expect(await scores.link(other.id, score.id, [foreign.id])).toBe(false);
    expect(await scores.link(mine.id, score.id, [foreign.id])).toBe(false);
    expect(await scores.link(mine.id, score.id, [post.id, foreign.id])).toBe(
      true
    );
    // a post keeps the first score it got
    expect(await scores.link(mine.id, copied.id, [post.id])).toBe(true);

    const found = await scores.getForPosts(
      mine.id,
      [post.id, foreign.id],
      ['Copied']
    );
    expect(found.map((item) => [item.line, item.posts]).sort()).toEqual([
      ['Copied', []],
      ['Linked', [{ postId: post.id }]],
    ]);
    expect(await scores.getForPosts(other.id, [post.id], ['Copied'])).toEqual(
      []
    );
  });

  it('waits for scheduled and new posts, not for drafts and old ones', async () => {
    const { id, channel, post } = await workspace();
    const [score] = await scores.create(id, [line('Waiting')]);
    const next = await post(new Date('2026-12-30'));
    const made = [
      next,
      await post(new Date('2026-12-30'), 'DRAFT'),
      await post(new Date('2026-12-01')),
    ];
    await post(new Date('2026-12-30'));
    await scores.link(
      id,
      score.id,
      made.map((item) => item.id)
    );

    expect(
      await scores.getWaiting(id, channel, new Date('2026-12-20'))
    ).toEqual([
      {
        id: next.id,
        publishDate: next.publishDate,
        hookScore: { hookScore: { line: 'Waiting', score: 70 } },
      },
    ]);
  });
});
