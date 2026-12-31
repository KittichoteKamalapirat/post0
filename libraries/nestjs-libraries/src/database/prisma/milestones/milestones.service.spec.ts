import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { NotificationService } from '../notifications/notification.service';
import { NotificationsRepository } from '../notifications/notifications.repository';
import { OrganizationRepository } from '../organizations/organization.repository';
import { PostsRepository } from '../posts/posts.repository';
import { MilestonesRepository } from './milestones.repository';
import { isCheckDue, MilestonesService } from './milestones.service';

jest.mock('@post0/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {},
}));
jest.mock('../posts/posts.service', () => ({ PostsService: class {} }));
jest.mock('../integrations/integration.service', () => ({
  IntegrationService: class {},
}));
jest.mock('@post0/nestjs-libraries/integrations/integration.manager', () => ({
  IntegrationManager: class {},
}));
jest.mock('../tools/tools.service', () => {
  const total = (metrics: any[], label: RegExp) => {
    const found = metrics.find((metric) => label.test(metric.label));
    return found && Number(found.data[0].total);
  };
  const median = (values: number[]) =>
    [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  return { total, median, VIEWS: /^views$/i };
});

const DAY = 24 * 60 * 60 * 1000;

describe('when a channel is checked', () => {
  const bangkok = 'Asia/Bangkok';
  // 9:10 in Bangkok
  const morning = new Date('2026-12-31T02:10:00Z');

  it.each([
    ['never checked, even at night', undefined, '2026-12-31T18:00:00Z', true],
    ['checked yesterday, at 9:10', '2026-12-30T02:10:00Z', morning, true],
    ['already checked today', morning, '2026-12-31T05:00:00Z', false],
    ['checked yesterday, before 9', '2026-12-30T02:10:00Z', '2026-12-31T01:50:00Z', false],
    ['checked yesterday, after 21', '2026-12-30T02:10:00Z', '2026-12-31T14:10:00Z', false],
    ['first looked at last night', '2026-12-30T19:00:00Z', morning, true],
  ])('%s', (_case, last, now, due) => {
    expect(isCheckDue(last && new Date(last), bangkok, new Date(now))).toBe(
      due
    );
  });

  it('goes by UTC for a time zone that does not exist', () => {
    const last = new Date('2026-12-30T10:00:00Z');
    expect(isCheckDue(last, 'Mars/Base', morning)).toBe(false);
    expect(isCheckDue(last, 'Mars/Base', new Date('2026-12-31T09:05:00Z'))).toBe(
      true
    );
  });
});

// Use a disposable, migrated local DB only. Never use the application's DB by default.
const url = process.env.POST0_WORKSPACE_TEST_URL;
const integration =
  url && new URL(url).hostname === '127.0.0.1' ? describe : describe.skip;

integration('milestone emails in PostgreSQL', () => {
  let db: PrismaClient;
  let views: Record<string, number | undefined>;
  let asked: string[];
  let sent: { to: string; subject: string }[];
  let service: MilestonesService;

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url });
  });
  afterAll(() => db.$disconnect());

  beforeEach(async () => {
    process.env.POST0_MILESTONE_EMAILS_ENABLED = 'true';
    // midday, so no test depends on the hour it runs at
    jest.useFakeTimers({
      now: new Date('2026-12-31T12:00:00Z'),
      doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval'],
    });
    // the sweep looks at every channel, so the ones of other tests go
    await db.integration.updateMany({ data: { disabled: true } });
    views = {};
    asked = [];
    sent = [];
    const model = { model: db } as never;
    const posts = new PostsRepository(
      model,
      model,
      model,
      model,
      model,
      model,
      model
    );
    service = new MilestonesService(
      new MilestonesRepository(model, model, model),
      { getViewMilestoneProviders: () => ['tiktok'] } as never,
      { checkAnalytics: async (): Promise<never[]> => [] } as never,
      {
        getPublishedPosts: posts.getPublishedPosts.bind(posts),
        checkPostAnalytics: async (_org: string, id: string) => {
          asked.push(id);
          return views[id] === undefined
            ? []
            : [{ label: 'Views', data: [{ total: String(views[id]) }] }];
        },
        milestoneEmail: async (_org: string, id: string, numbers: object) => ({
          subject: JSON.stringify({ id, ...numbers }),
          html: '',
        }),
      } as never,
      new NotificationService(
        new NotificationsRepository(model, model),
        {
          sendEmail: async (to: string, subject: string) => {
            sent.push({ to, subject });
          },
        } as never,
        new OrganizationRepository(model, model, model),
        {} as never
      )
    );
  });
  afterEach(() => {
    jest.useRealTimers();
    delete process.env.POST0_MILESTONE_EMAILS_ENABLED;
  });

  const later = (ms: number) => jest.setSystemTime(Date.now() + ms);
  const member = async (org: string, user: object = {}, disabled = false) => {
    const email = `${randomUUID()}@example.com`;
    await db.userOrganization.create({
      data: {
        disabled,
        role: 'SUPERADMIN',
        organization: { connect: { id: org } },
        user: { create: { email, timezone: 0, ...user } },
      },
    });
    return email;
  };
  const channel = async (organizationId: string, providerIdentifier = 'tiktok') =>
    (
      await db.integration.create({
        data: {
          organizationId,
          internalId: randomUUID(),
          name: 'Chef',
          providerIdentifier,
          type: 'social',
          token: 'x',
        },
      })
    ).id;
  const post = async (
    organizationId: string,
    integrationId: string,
    count: number | undefined,
    daysAgo = 3
  ) => {
    const { id } = await db.post.create({
      data: {
        organizationId,
        integrationId,
        state: 'PUBLISHED',
        publishDate: new Date(Date.now() - daysAgo * DAY),
        content: 'Tom yum',
        group: randomUUID(),
        releaseId: '1',
        releaseURL: 'https://tiktok.test/1',
      },
    });
    views[id] = count;
    return id;
  };
  // a channel with 5 posts that was looked at yesterday
  const workspace = async () => {
    const { id: org } = await db.organization.create({ data: { name: 'Org' } });
    const email = await member(org);
    const tiktok = await channel(org);
    const posts = [];
    for (const count of [100, 200, 300, 400]) {
      posts.push(await post(org, tiktok, count));
    }
    const star = await post(org, tiktok, 500);
    await service.checkDueChannels();
    expect(sent).toEqual([]);
    later(DAY);
    return { org, email, tiktok, posts, star };
  };

  it('emails once about a post that passed a mark and is the best', async () => {
    const { email, star } = await workspace();
    views[star] = 1240;

    await service.checkDueChannels();
    await service.checkDueChannels();
    later(8 * DAY);
    await service.checkDueChannels();

    expect(sent.map(({ to }) => to)).toEqual([email]);
    expect(JSON.parse(sent[0].subject)).toEqual({
      id: star,
      mark: 1000,
      views: 1240,
      usual: 300,
    });
  });

  it('says nothing about marks passed before the first look', async () => {
    const { id: org } = await db.organization.create({ data: { name: 'Org' } });
    await member(org);
    const tiktok = await channel(org);
    for (const count of [1, 2, 3, 4, 5000]) {
      await post(org, tiktok, count);
    }
    for (let day = 0; day < 3; day++) {
      await service.checkDueChannels();
      later(DAY);
    }
    expect(sent).toEqual([]);
  });

  it('says nothing about a post that could not be read before', async () => {
    const { org, tiktok } = await workspace();
    const unread = await post(org, tiktok, undefined, 5);
    for (let old = 0; old < 9; old++) {
      await post(org, tiktok, 10, 5);
    }
    await service.checkDueChannels();
    later(DAY);
    views[unread] = 5000;
    await service.checkDueChannels();
    expect(sent).toEqual([]);
  });

  it('emails about a post newer than the last look', async () => {
    const { org, tiktok } = await workspace();
    const fresh = await post(org, tiktok, 1500, 0.5);
    await service.checkDueChannels();
    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0].subject)).toMatchObject({ id: fresh });
  });

  it('says nothing after a gap, when a mark may be old news', async () => {
    const { star } = await workspace();
    later(5 * DAY);
    views[star] = 1240;
    await service.checkDueChannels();
    later(DAY);
    await service.checkDueChannels();
    expect(sent).toEqual([]);
  });

  it('says nothing when an older post did better', async () => {
    const { org, tiktok, star } = await workspace();
    await post(org, tiktok, 9000, 200);
    views[star] = 1240;
    await service.checkDueChannels();
    expect(sent).toEqual([]);
  });

  it('asks about older posts only when there may be news', async () => {
    const { org, tiktok, star } = await workspace();
    const old = await post(org, tiktok, 5, 200);
    asked = [];
    await service.checkDueChannels();
    expect(asked).not.toContain(old);
    later(DAY);
    views[star] = 1240;
    await service.checkDueChannels();
    expect(asked).toContain(old);
    expect(sent).toHaveLength(1);
  });

  it('needs 5 posts to call one the best', async () => {
    const { posts, star } = await workspace();
    await db.post.update({
      where: { id: posts[0] },
      data: { deletedAt: new Date() },
    });
    views[star] = 1240;
    await service.checkDueChannels();
    expect(sent).toEqual([]);
  });

  it('waits a day when most posts could not be read', async () => {
    const { posts, star } = await workspace();
    const before = { ...views };
    posts.forEach((id) => (views[id] = undefined));
    views[star] = 1240;
    await service.checkDueChannels();
    expect(sent).toEqual([]);

    views = { ...before, [star]: 1300 };
    later(DAY);
    await service.checkDueChannels();
    expect(sent).toHaveLength(1);
  });

  it('emails a person once a week at most', async () => {
    const { posts, star } = await workspace();
    views[star] = 1240;
    await service.checkDueChannels();
    later(DAY);
    views[posts[0]] = 2000;
    await service.checkDueChannels();
    expect(sent).toHaveLength(1);
    for (let day = 0; day < 7; day++) {
      later(DAY);
      await service.checkDueChannels();
    }
    views[posts[0]] = 12000;
    later(DAY);
    await service.checkDueChannels();
    expect(sent).toHaveLength(2);
    expect(JSON.parse(sent[1].subject)).toMatchObject({ mark: 10000 });
  });

  it('emails only members who want it and can open the workspace', async () => {
    const { org, email, star } = await workspace();
    await member(org, { sendMilestoneEmails: false });
    await member(org, {}, true);
    await member(org, { activated: false });
    await member(org, { deletedAt: new Date() });
    await member(org, { email: `guest-${randomUUID()}@guest.post0.invalid` });
    views[star] = 1240;
    await service.checkDueChannels();
    expect(sent.map(({ to }) => to)).toEqual([email]);
  });

  it('leaves alone a platform that does not allow it', async () => {
    const { id: org } = await db.organization.create({ data: { name: 'Org' } });
    await post(org, await channel(org, 'youtube'), 10);
    await service.checkDueChannels();
    expect(asked).toEqual([]);
  });

  it('does nothing while it is switched off', async () => {
    const { star } = await workspace();
    asked = [];
    views[star] = 1240;
    delete process.env.POST0_MILESTONE_EMAILS_ENABLED;
    await service.checkDueChannels();
    expect(asked).toEqual([]);
  });
});
