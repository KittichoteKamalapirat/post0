import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { MilestonesService } from '../milestones/milestones.service';
import { NotificationService } from '../notifications/notification.service';
import { NotificationsRepository } from '../notifications/notifications.repository';
import { OrganizationRepository } from '../organizations/organization.repository';
import { PostsRepository } from '../posts/posts.repository';
import { WeeklyResultRepository } from './weekly-result.repository';
import { isResultDue, WeeklyResultService } from './weekly-result.service';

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
const MONDAY = new Date('2027-01-04T12:00:00Z');

describe('when a weekly result is due', () => {
  it.each([
    ['Monday 9:10 in Bangkok', 'Asia/Bangkok', '2027-01-04T02:10:00Z', true],
    ['Monday 8:50 in Bangkok', 'Asia/Bangkok', '2027-01-04T01:50:00Z', false],
    ['Monday 21:10 in Bangkok', 'Asia/Bangkok', '2027-01-04T14:10:00Z', false],
    ['Tuesday in Bangkok', 'Asia/Bangkok', '2027-01-05T05:00:00Z', false],
    [
      'still Sunday in New York',
      'America/New_York',
      '2027-01-04T02:10:00Z',
      false,
    ],
    [
      'a time zone that does not exist',
      'Mars/Base',
      '2027-01-04T10:00:00Z',
      true,
    ],
  ])('%s', (_case, timeZone, now, due) => {
    expect(isResultDue(timeZone, new Date(now))).toBe(due);
  });
});

// Use a disposable, migrated local DB only. Never use the application's DB by default.
const url = process.env.POST0_WORKSPACE_TEST_URL;
const integration =
  url && new URL(url).hostname === '127.0.0.1' ? describe : describe.skip;

integration('weekly results in PostgreSQL', () => {
  let db: PrismaClient;
  let views: Record<string, number | undefined>;
  let sent: { to: string; subject: string }[];
  let service: WeeklyResultService;

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url });
  });
  afterAll(() => db.$disconnect());

  beforeEach(async () => {
    process.env.POST0_WEEKLY_RESULT_ENABLED = 'true';
    jest.useFakeTimers({
      now: MONDAY,
      doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval'],
    });
    // the sweep looks at every channel, so the ones of other tests go
    await db.integration.updateMany({ data: { disabled: true } });
    views = {};
    sent = [];
    const model = { model: db } as never;
    const repository = new PostsRepository(
      model,
      model,
      model,
      model,
      model,
      model,
      model
    );
    const posts = {
      getPublishedPosts: repository.getPublishedPosts.bind(repository),
      checkPostAnalytics: async (_org: string, id: string) =>
        views[id] === undefined
          ? []
          : [{ label: 'Views', data: [{ total: String(views[id]) }] }],
      weeklyResultEmail: async (_org: string, id: string, numbers: object) => ({
        subject: JSON.stringify({ id, ...numbers }),
        html: '',
      }),
    } as never;
    const channels = {
      checkAnalytics: async (): Promise<never[]> => [],
    } as never;
    const manager = { getViewMilestoneProviders: () => ['tiktok'] } as never;
    service = new WeeklyResultService(
      new WeeklyResultRepository(model),
      manager,
      channels,
      new MilestonesService({} as never, manager, channels, posts, {} as never),
      posts,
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
    delete process.env.POST0_WEEKLY_RESULT_ENABLED;
  });

  const later = (ms: number) => jest.setSystemTime(Date.now() + ms);
  const member = async (org: string, user: object = {}) => {
    const email = `${randomUUID()}@example.com`;
    await db.userOrganization.create({
      data: {
        role: 'SUPERADMIN',
        organization: { connect: { id: org } },
        user: { create: { email, timezone: 0, ...user } },
      },
    });
    return email;
  };
  const channel = async (
    organizationId: string,
    providerIdentifier = 'tiktok'
  ) =>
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
  const workspace = async () => {
    const { id: org } = await db.organization.create({ data: { name: 'Org' } });
    return { org, email: await member(org), tiktok: await channel(org) };
  };

  it('sends one result a week, about the posts of that week', async () => {
    const { org, email, tiktok } = await workspace();
    for (const count of [100, 200, 300, 400, 9000]) {
      await post(org, tiktok, count, 20);
    }
    const best = await post(org, tiktok, 900);
    await post(org, tiktok, 50);

    await service.sendDueResults();
    later(60 * 60 * 1000);
    await service.sendDueResults();

    expect(sent.map(({ to }) => to)).toEqual([email]);
    expect(JSON.parse(sent[0].subject)).toEqual({
      id: best,
      posts: 2,
      total: 950,
      views: 900,
      usual: 300,
    });

    // an hour earlier in the day than last time
    later(7 * DAY - 2 * 60 * 60 * 1000);
    await post(org, tiktok, 10, 1);
    await service.sendDueResults();
    expect(sent).toHaveLength(2);
  });

  it('picks the post that did best for its own channel', async () => {
    const { org, tiktok } = await workspace();
    const small = await channel(org);
    for (let old = 0; old < 5; old++) {
      await post(org, tiktok, 1000, 20);
      await post(org, small, 10, 20);
    }
    await post(org, tiktok, 1100);
    const star = await post(org, small, 90);
    await service.sendDueResults();
    expect(JSON.parse(sent[0].subject)).toMatchObject({ id: star, usual: 10 });
  });

  it('claims nothing usual for a new channel', async () => {
    const { org, tiktok } = await workspace();
    const most = await post(org, tiktok, 7);
    await post(org, tiktok, 3);
    await service.sendDueResults();
    expect(JSON.parse(sent[0].subject)).toEqual({
      id: most,
      posts: 2,
      total: 10,
      views: 7,
    });
  });

  it('tries again in an hour when no views could be read', async () => {
    const { org, tiktok } = await workspace();
    const unread = await post(org, tiktok, undefined);
    await service.sendDueResults();
    expect(sent).toEqual([]);
    views[unread] = 5;
    later(60 * 60 * 1000);
    await service.sendDueResults();
    expect(sent).toHaveLength(1);
  });

  it('waits for posts that could not be read, until the last hour', async () => {
    const { org, tiktok } = await workspace();
    await post(org, tiktok, 100);
    await post(org, tiktok, undefined);
    await service.sendDueResults();
    expect(sent).toEqual([]);
    later(8 * 60 * 60 * 1000);
    await service.sendDueResults();
    expect(JSON.parse(sent[0].subject)).toMatchObject({ posts: 1, total: 100 });
  });

  it('never calls a week quiet when a new channel did well', async () => {
    const { org, tiktok } = await workspace();
    for (let old = 0; old < 5; old++) {
      await post(org, tiktok, 100, 20);
    }
    await post(org, tiktok, 30);
    const star = await post(org, await channel(org), 50000);
    await service.sendDueResults();
    const told = JSON.parse(sent[0].subject);
    expect(told).toMatchObject({ id: star, views: 50000 });
    expect(told.usual).toBeUndefined();
  });

  it('says nothing after a week without posts, or on a platform it cannot read', async () => {
    const { org, tiktok } = await workspace();
    await post(org, tiktok, 100, 8);
    await post(org, await channel(org, 'youtube'), 100);
    await service.sendDueResults();
    expect(sent).toEqual([]);
  });

  it('leaves out members who switched it off', async () => {
    const { org, email, tiktok } = await workspace();
    await member(org, { sendWeeklyResultEmails: false });
    await post(org, tiktok, 100);
    await service.sendDueResults();
    expect(sent.map(({ to }) => to)).toEqual([email]);
  });

  it('does nothing on other days, or while it is switched off', async () => {
    const { org, tiktok } = await workspace();
    await post(org, tiktok, 100);
    later(DAY);
    await service.sendDueResults();
    jest.setSystemTime(MONDAY);
    delete process.env.POST0_WEEKLY_RESULT_ENABLED;
    await service.sendDueResults();
    expect(sent).toEqual([]);
  });
});
