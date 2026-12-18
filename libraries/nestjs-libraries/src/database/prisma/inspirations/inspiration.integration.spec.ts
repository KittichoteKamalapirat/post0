import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma.service';
import { AuthIdentityRepository } from '../auth-identities/auth-identity.repository';
import { IntegrationRepository } from '../integrations/integration.repository';
import { WorkspaceRepository } from '../organizations/workspace.repository';
import { WorkspaceService } from '../organizations/workspace.service';
import { InspirationRepository } from './inspiration.repository';
import { InspirationService } from './inspiration.service';

jest.mock('../posts/posts.service', () => ({ PostsService: class {} }));

// local storage: no workspace prefix, files follow their rows
const mockStorage = { uploadSimple: jest.fn(), removeFile: jest.fn() };
jest.mock('@post0/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => mockStorage },
}));

jest.mock('file-type', () => ({
  fileTypeFromBuffer: async (body: Buffer) =>
    body[0] === 0xff && body[1] === 0xd8
      ? { mime: 'image/jpeg', ext: 'jpg' }
      : undefined,
}));

// Use a disposable, migrated local DB only. Never use the application's DB by default.
const url = process.env.POST0_WORKSPACE_TEST_URL;
const integration =
  url && new URL(url).hostname === '127.0.0.1' ? describe : describe.skip;

const video = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

// Answers for a YouTube link and for a TikTok link, whose cover expires
const provider = {
  identifier: 'youtube',
  name: 'YouTube',
  linkInformation: async (link: URL) =>
    link.hostname === 'www.youtube.com'
      ? {
          url: video(link.searchParams.get('v')!),
          title: `Title ${link.searchParams.get('v')}`,
          author: 'Author',
          cover: link.searchParams.get('expires')
            ? { url: 'https://p16.tiktokcdn.com/cover.jpeg', expires: true }
            : { url: 'https://i.ytimg.com/vi/x/hqdefault.jpg', expires: false },
        }
      : undefined,
};

integration('saved links in PostgreSQL', () => {
  let db: PrismaService;
  let auth: AuthIdentityRepository;
  let repository: InspirationRepository;
  let inspirations: InspirationService;
  let workspaces: WorkspaceService;
  let integrations: IntegrationRepository;
  const erase = jest.fn();

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url }) as PrismaService;
    auth = new AuthIdentityRepository(db);
    repository = new InspirationRepository(db);
    inspirations = new InspirationService(repository, {
      getLinkInformationProviders: () => [provider],
    } as never);
    workspaces = new WorkspaceService(
      new WorkspaceRepository(db),
      { enabled: () => true, displayPlan: async () => 'free' } as never,
      { deleteIntegrationsForAccount: erase } as never,
      { stopScheduledWorkflow: jest.fn() } as never
    );
    integrations = new IntegrationRepository(
      { model: db } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      db as never
    );
  });
  afterAll(async () => {
    await db.$disconnect();
  });
  beforeEach(() => {
    jest.restoreAllMocks();
    erase.mockClear();
    mockStorage.uploadSimple
      .mockReset()
      .mockImplementation(
        async () => `https://app.example/uploads/${randomUUID()}.jpg`
      );
    mockStorage.removeFile.mockReset().mockResolvedValue(undefined);
  });

  async function create(guest = false) {
    const org = await db.organization.create({
      data: {
        name: 'My workspace',
        post0Guest: guest,
        users: {
          create: {
            role: 'SUPERADMIN',
            user: {
              create: {
                email: randomUUID() + '@example.invalid',
                timezone: 0,
                post0Guest: guest,
              },
            },
          },
        },
      },
      select: { id: true, users: { select: { userId: true } } },
    });
    return { orgId: org.id, userId: org.users[0].userId };
  }

  const channel = (organizationId: string, name = 'Channel') =>
    db.integration.create({
      data: {
        organizationId,
        internalId: randomUUID(),
        name,
        providerIdentifier: 'youtube',
        type: 'social',
        token: 'fixture',
      },
    });

  const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

  // Holds every save at its first look at the link until `requests` of them
  // have looked, so all of them go on to write the same link
  const saveTogether = (requests: number) => {
    const look = repository.getByUrl.bind(repository);
    let looked = 0;
    let release: () => void;
    const everyone = new Promise<void>((done) => (release = done));
    jest
      .spyOn(repository, 'getByUrl')
      .mockImplementation(async (...args: Parameters<typeof look>) => {
        const row = await look(...args);
        if (++looked >= requests) release();
        await everyone;
        return row;
      });
  };

  it('saves a link once when many requests save it at the same time', async () => {
    const { orgId } = await create();
    const first = await channel(orgId);
    const id = randomUUID().slice(0, 11);
    jest
      .spyOn(global, 'fetch')
      .mockImplementation(async () => new Response(JPEG));
    saveTogether(8);

    const results = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        inspirations.save(orgId, {
          url: `${video(id)}&expires=1`,
          note: `note ${index}`,
          channelIds: [first.id],
        })
      )
    );

    expect(results.filter((result) => result.created)).toHaveLength(1);
    const rows = await db.inspiration.findMany({
      where: { organizationId: orgId },
      include: { channels: true },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].channels).toHaveLength(1);
    for (const { inspiration } of results) {
      expect(inspiration).toMatchObject({ id: rows[0].id, note: rows[0].note });
    }
    // a request that copied a cover and lost removes its copy, the winner's stays
    expect(mockStorage.uploadSimple).toHaveBeenCalledTimes(8);
    expect(mockStorage.removeFile).toHaveBeenCalledTimes(7);
    expect(mockStorage.removeFile).not.toHaveBeenCalledWith(rows[0].cover);
    expect(rows[0].cover).toMatch(/^https:\/\/app\.example\/uploads\//);
  });

  it('returns a saved link unchanged, whatever a later save brings', async () => {
    const { orgId } = await create();
    const id = randomUUID().slice(0, 11);
    const channelA = await channel(orgId);

    const first = await inspirations.save(orgId, {
      url: video(id),
      note: 'first',
      channelIds: [channelA.id],
    });
    const again = await inspirations.save(orgId, {
      url: `${video(id)}&t=9&si=x`,
      note: 'second',
    });

    expect(first.created).toBe(true);
    expect(again).toEqual({ created: false, inspiration: first.inspiration });
    expect(first.inspiration).toMatchObject({
      note: 'first',
      channelIds: [channelA.id],
      usedAt: null,
    });
  });

  it('removes, restores and saves again as a fresh save', async () => {
    const { orgId } = await create();
    const [a, b] = [await channel(orgId, 'A'), await channel(orgId, 'B')];
    const id = randomUUID().slice(0, 11);
    jest
      .spyOn(global, 'fetch')
      .mockImplementation(async () => new Response(JPEG));
    const { inspiration } = await inspirations.save(orgId, {
      url: `${video(id)}&expires=1`,
      note: 'before',
      channelIds: [a.id],
    });
    await inspirations.update(orgId, inspiration.id, { used: true });
    const used = await inspirations.list(orgId, {});
    expect(used.results[0].usedAt).not.toBeNull();

    await expect(inspirations.remove(orgId, inspiration.id)).resolves.toEqual({
      id: inspiration.id,
    });
    await expect(inspirations.remove(orgId, inspiration.id)).resolves.toEqual({
      id: inspiration.id,
    });
    expect((await inspirations.list(orgId, {})).results).toEqual([]);
    await expect(
      inspirations.update(orgId, inspiration.id, { note: 'x' })
    ).rejects.toMatchObject({ status: 404 });
    await expect(inspirations.preview(orgId, video(id))).resolves.toMatchObject(
      { saved: null }
    );

    // restore: as it was, including its place in the list
    const restored = await inspirations.restore(orgId, inspiration.id);
    expect(restored).toEqual(used.results[0]);
    expect(await inspirations.restore(orgId, inspiration.id)).toEqual(restored);

    await pause(20);
    await inspirations.remove(orgId, inspiration.id);
    mockStorage.uploadSimple.mockClear();
    const revived = await inspirations.save(orgId, {
      url: video(id),
      note: 'after',
      channelIds: [b.id],
    });
    expect(revived.created).toBe(true);
    expect(revived.inspiration).toMatchObject({
      id: inspiration.id,
      note: 'after',
      usedAt: null,
      channelIds: [b.id],
      // the copy made when it was first saved is kept
      cover: inspiration.cover,
    });
    expect(new Date(revived.inspiration.createdAt).getTime()).toBeGreaterThan(
      new Date(inspiration.createdAt).getTime()
    );
    expect(mockStorage.uploadSimple).not.toHaveBeenCalled();
    expect(
      await db.inspiration.count({ where: { organizationId: orgId } })
    ).toBe(1);
  });

  it('revives a removed link once when many requests save it at the same time', async () => {
    const { orgId } = await create();
    const id = randomUUID().slice(0, 11);
    const { inspiration } = await inspirations.save(orgId, { url: video(id) });
    await inspirations.remove(orgId, inspiration.id);
    saveTogether(6);

    const results = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        inspirations.save(orgId, { url: video(id), note: `note ${index}` })
      )
    );

    expect(results.filter((result) => result.created)).toHaveLength(1);
    const winner = results.find((result) => result.created)!;
    for (const { inspiration: seen } of results) {
      expect(seen.note).toBe(winner.inspiration.note);
    }
    expect(
      await db.inspiration.count({ where: { organizationId: orgId } })
    ).toBe(1);
  });

  it('keeps one workspace out of another', async () => {
    const [one, two] = [await create(), await create()];
    const mine = await channel(one.orgId);
    const theirs = await channel(two.orgId);
    const id = randomUUID().slice(0, 11);
    const { inspiration } = await inspirations.save(one.orgId, {
      url: video(id),
      note: 'private',
      channelIds: [mine.id],
    });

    await expect(
      inspirations.save(two.orgId, { url: video(id), channelIds: [mine.id] })
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      inspirations.update(two.orgId, inspiration.id, { note: 'mine now' })
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      inspirations.update(two.orgId, inspiration.id, {
        channelIds: [theirs.id],
      })
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      inspirations.remove(two.orgId, inspiration.id)
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      inspirations.restore(two.orgId, inspiration.id)
    ).rejects.toMatchObject({ status: 404 });
    expect((await inspirations.list(two.orgId, {})).results).toEqual([]);
    expect(
      (await inspirations.list(two.orgId, { channelId: mine.id })).results
    ).toEqual([]);
    expect(await inspirations.preview(two.orgId, video(id))).toMatchObject({
      saved: null,
    });

    // the same link in the other workspace is its own save
    const other = await inspirations.save(two.orgId, {
      url: video(id),
      note: 'theirs',
      channelIds: [theirs.id],
    });
    expect(other.created).toBe(true);
    expect(other.inspiration.id).not.toBe(inspiration.id);
    expect((await inspirations.list(one.orgId, {})).results[0]).toMatchObject({
      id: inspiration.id,
      note: 'private',
    });
  });

  it('leaves out a channel that was disconnected, and drops its rows with the channel', async () => {
    const { orgId } = await create();
    const [kept, gone] = [await channel(orgId), await channel(orgId)];
    const id = randomUUID().slice(0, 11);
    const { inspiration } = await inspirations.save(orgId, {
      url: video(id),
      channelIds: [kept.id, gone.id],
    });

    await db.integration.update({
      where: { id: gone.id },
      data: { deletedAt: new Date() },
    });
    const [listed] = (await inspirations.list(orgId, {})).results;
    expect(listed.channelIds).toEqual([kept.id]);
    expect(
      (await inspirations.list(orgId, { channelId: gone.id })).results
    ).toEqual([]);
    await expect(
      inspirations.update(orgId, inspiration.id, { channelIds: [gone.id] })
    ).rejects.toMatchObject({ status: 400 });

    await db.integration.delete({ where: { id: kept.id } });
    expect(
      await db.inspirationChannels.count({
        where: { inspirationId: inspiration.id, integrationId: kept.id },
      })
    ).toBe(0);
    expect(await db.inspiration.count({ where: { id: inspiration.id } })).toBe(
      1
    );
  });

  it('lists newest first, 30 to a page, and filters by platform, channel, use and text', async () => {
    const { orgId } = await create();
    const mine = await channel(orgId);
    const base = Date.now() - 100 * 60 * 1000;
    await db.inspiration.createMany({
      data: Array.from({ length: 35 }, (_, index) => ({
        organizationId: orgId,
        url: `https://example.test/${index}`,
        platform: index % 5 === 0 ? 'tiktok' : 'youtube',
        title: index === 7 ? 'Morning ROUTINE hook' : `Video ${index}`,
        author: index === 9 ? 'Some Author' : null,
        note: index === 11 ? 'use as an opener' : null,
        usedAt: index % 2 === 0 ? new Date() : null,
        createdAt: new Date(base + index * 60 * 1000),
      })),
    });
    const rows = await db.inspiration.findMany({
      where: {
        organizationId: orgId,
        url: { in: ['https://example.test/3', 'https://example.test/4'] },
      },
    });
    await db.inspirationChannels.createMany({
      data: rows.map((row) => ({
        inspirationId: row.id,
        integrationId: mine.id,
      })),
    });
    await db.inspiration.updateMany({
      where: { organizationId: orgId, url: 'https://example.test/34' },
      data: { deletedAt: new Date() },
    });

    const first = await inspirations.list(orgId, { page: 1 });
    const second = await inspirations.list(orgId, { page: 2 });
    expect(first.pages).toBe(2);
    expect(first.results).toHaveLength(30);
    expect(second.results).toHaveLength(4);
    expect(first.results[0].url).toBe('https://example.test/33');
    expect(second.results[second.results.length - 1].url).toBe(
      'https://example.test/0'
    );

    const urls = async (query: object) =>
      (await inspirations.list(orgId, { page: 1, ...query })).results
        .map((result) => result.url.split('/').pop())
        .sort();
    expect(await urls({ platform: 'tiktok' })).toEqual(
      ['0', '10', '15', '20', '25', '30', '5'].sort()
    );
    expect(await urls({ channelId: mine.id })).toEqual(['3', '4']);
    expect(await urls({ unused: true })).toHaveLength(17);
    expect(await urls({ search: 'morning routine' })).toEqual(['7']);
    expect(await urls({ search: 'SOME author' })).toEqual(['9']);
    expect(await urls({ search: 'an opener' })).toEqual(['11']);
    expect(await urls({ search: 'example.test/2' })).toHaveLength(11);
    expect(await urls({ search: '100%' })).toEqual([]);
    expect(await urls({ platform: 'tiktok', unused: true })).toEqual(
      ['5', '15', '25'].sort()
    );
  });

  describe('guest workspaces', () => {
    it('count as content, so a guest with only saved links is kept and can be merged', async () => {
      const { orgId, userId } = await create();
      const empty = await create(true);
      const guest = await create(true);
      await inspirations.save(guest.orgId, {
        url: video(randomUUID().slice(0, 11)),
        note: 'only content',
      });

      expect(
        await auth.claimGuestForUser(empty.userId, userId)
      ).toBeUndefined();
      expect(await auth.claimGuestForUser(guest.userId, userId)).toBe(
        guest.orgId
      );
      expect((await workspaces.actions(userId, orgId)).mergeSources).toEqual([
        { id: guest.orgId, name: 'My workspace' },
      ]);
    });

    it('keep a guest with only removed links, but offer nothing to merge', async () => {
      const { orgId, userId } = await create();
      const guest = await create(true);
      const { inspiration } = await inspirations.save(guest.orgId, {
        url: video(randomUUID().slice(0, 11)),
      });
      await inspirations.remove(guest.orgId, inspiration.id);

      expect(await auth.claimGuestForUser(guest.userId, userId)).toBe(
        guest.orgId
      );
      expect((await workspaces.actions(userId, orgId)).mergeSources).toEqual(
        []
      );
    });

    it('merge into an account, where the account’s own save stays and its removed links make room', async () => {
      const { orgId, userId } = await create();
      const both = video(randomUUID().slice(0, 11));
      const onlyGuest = video(randomUUID().slice(0, 11));
      const removedByGuest = video(randomUUID().slice(0, 11));
      const removedByAccount = video(randomUUID().slice(0, 11));
      jest
        .spyOn(global, 'fetch')
        .mockImplementation(async () => new Response(JPEG));

      const own = await inspirations.save(orgId, {
        url: both,
        note: 'account',
      });
      const ownRemoved = await inspirations.save(orgId, { url: removedByAccount });
      await inspirations.remove(orgId, ownRemoved.inspiration.id);

      const guest = await create(true);
      const guestChannel = await channel(guest.orgId);
      const bothAsGuest = await inspirations.save(guest.orgId, {
        url: both,
        note: 'guest',
      });
      const carried = await inspirations.save(guest.orgId, {
        url: `${onlyGuest}&expires=1`,
        note: 'carried',
        channelIds: [guestChannel.id],
      });
      const gone = await inspirations.save(guest.orgId, {
        url: removedByGuest,
      });
      await inspirations.remove(guest.orgId, gone.inspiration.id);
      const stillSaved = await inspirations.save(guest.orgId, {
        url: removedByAccount,
        note: 'guest again',
      });

      expect(await auth.claimGuestForUser(guest.userId, userId)).toBe(
        guest.orgId
      );
      await workspaces.merge(userId, orgId, guest.orgId);

      const mine = await db.inspiration.findMany({
        where: { organizationId: orgId },
        include: { channels: true },
      });
      const byUrl = Object.fromEntries(mine.map((row) => [row.url, row]));
      expect(Object.keys(byUrl).sort()).toEqual(
        [both, onlyGuest, removedByGuest, removedByAccount].sort()
      );
      // the account's own save wins
      expect(byUrl[both]).toMatchObject({
        id: own.inspiration.id,
        note: 'account',
      });
      // a link the account removed comes back when the guest still has it
      expect(byUrl[removedByAccount]).toMatchObject({
        id: stillSaved.inspiration.id,
        note: 'guest again',
        deletedAt: null,
      });
      // the others moved with their state, cover and channels
      expect(byUrl[onlyGuest]).toMatchObject({
        id: carried.inspiration.id,
        note: 'carried',
        cover: carried.inspiration.cover,
      });
      expect(byUrl[onlyGuest].channels.map((c) => c.integrationId)).toEqual([
        guestChannel.id,
      ]);
      expect(byUrl[removedByGuest].deletedAt).not.toBeNull();
      expect((await inspirations.list(orgId, {})).results).toHaveLength(3);

      // the guest's copies of the shared links stay behind with the retired workspace
      const left = await db.inspiration.findMany({
        where: { organizationId: guest.orgId },
        select: { id: true },
      });
      expect(left.map((row) => row.id)).toEqual(
        [bothAsGuest.inspiration.id]
      );
      expect(erase).toHaveBeenCalledWith(guest.orgId);

      // erasing the retired workspace removes what stayed and nothing of the account
      await integrations.deleteIntegrationsForAccount(guest.orgId);
      expect(
        await db.inspiration.count({ where: { organizationId: guest.orgId } })
      ).toBe(0);
      expect(
        await db.inspiration.count({ where: { organizationId: orgId } })
      ).toBe(4);
      expect(
        await db.inspirationChannels.count({
          where: { inspirationId: carried.inspiration.id },
        })
      ).toBe(1);
    });
  });

  it('erases every saved link and its stored cover with a workspace', async () => {
    process.env.FRONTEND_URL = 'https://app.example';
    const [gone, kept] = [await create(), await create()];
    const mine = await channel(gone.orgId);
    const stored = 'https://app.example/uploads/2026/12/18/cover.jpg';
    const { inspiration } = await inspirations.save(gone.orgId, {
      url: video(randomUUID().slice(0, 11)),
      channelIds: [mine.id],
    });
    await db.inspiration.update({
      where: { id: inspiration.id },
      data: { cover: stored },
    });
    await inspirations.save(gone.orgId, {
      url: video(randomUUID().slice(0, 11)),
    });
    await inspirations.save(kept.orgId, {
      url: video(randomUUID().slice(0, 11)),
    });

    await integrations.deleteIntegrationsForAccount(gone.orgId);

    expect(mockStorage.removeFile).toHaveBeenCalledWith(stored);
    expect(
      await db.inspiration.count({ where: { organizationId: gone.orgId } })
    ).toBe(0);
    expect(
      await db.inspirationChannels.count({
        where: { inspirationId: inspiration.id },
      })
    ).toBe(0);
    expect(
      await db.inspiration.count({ where: { organizationId: kept.orgId } })
    ).toBe(1);
  });
});
