import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { PrismaService } from '../prisma.service';
import { LeagueRepository } from './league.repository';
import { LeagueService } from './league.service';

dayjs.extend(utc);

// Use a disposable, migrated local DB only. Never use the application's DB by default.
const url = process.env.POST0_WORKSPACE_TEST_URL;
const integration =
  url && new URL(url).hostname === '127.0.0.1' ? describe : describe.skip;

type Joined = Extract<
  Awaited<ReturnType<LeagueService['getLeague']>>,
  { joined: true }
>;

integration('the League in PostgreSQL', () => {
  let db: PrismaService;
  let service: LeagueService;
  const env = process.env;
  const week = dayjs.utc('2031-01-06');
  const at = (day: number, hour = 12) => week.add(day, 'day').add(hour, 'hour');

  beforeAll(() => {
    db = new PrismaClient({ datasourceUrl: url }) as PrismaService;
    service = new LeagueService(new LeagueRepository(db));
  });
  afterAll(async () => {
    await db.$disconnect();
  });
  beforeEach(async () => {
    process.env = { ...env, POST0_LEAGUE_ENABLED: 'true' };
    // the League is one game for everybody, so every test starts it empty
    await db.leagueMember.deleteMany({});
  });
  afterEach(() => {
    process.env = env;
  });

  const workspace = async (referredById?: string) =>
    (
      await db.organization.create({
        data: { name: 'My workspace', referredById },
        select: { id: true },
      })
    ).id;

  // a published post on a day of the week, made the hour before it went out
  const post = async (org: string, when: dayjs.Dayjs, data: object = {}) => {
    const channel =
      (await db.integration.findFirst({ where: { organizationId: org } })) ||
      (await db.integration.create({
        data: {
          internalId: randomUUID(),
          organizationId: org,
          name: 'Channel',
          providerIdentifier: 'tiktok',
          type: 'social',
          token: 'token',
        },
      }));
    return db.post.create({
      data: {
        organizationId: org,
        integrationId: channel.id,
        content: 'Post',
        group: randomUUID(),
        state: 'PUBLISHED',
        releaseId: 'released',
        releaseURL: 'https://tiktok.test/1',
        publishDate: when.toDate(),
        createdAt: when.subtract(1, 'hour').toDate(),
        ...data,
      },
    });
  };

  const member = async (
    name: string,
    joinedAt = at(0, 1),
    referredById?: string
  ) => {
    const org = await workspace(referredById);
    await db.leagueMember.create({
      data: { organizationId: org, name, createdAt: joinedAt.toDate() },
    });
    return org;
  };

  const league = async (org: string, now: dayjs.Dayjs) =>
    (await service.getLeague(org, now)) as Joined;

  it('is not found while the League is switched off', async () => {
    process.env.POST0_LEAGUE_ENABLED = 'false';
    const org = await workspace();

    await expect(service.getLeague(org)).rejects.toMatchObject({ status: 404 });
    await expect(service.join(org, { name: 'Andy' })).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.leave(org)).rejects.toMatchObject({ status: 404 });
    expect(
      await db.leagueMember.count({ where: { organizationId: org } })
    ).toBe(0);
  });

  it('shows nothing of the League to a workspace that has not joined', async () => {
    expect(await service.getLeague(await workspace())).toEqual({
      joined: false,
    });
  });

  it('joins once, in the first tier, and keeps the first name', async () => {
    const org = await workspace();

    const joined = await service.join(org, { name: 'Coach Andy' });
    const again = await service.join(org, { name: 'Somebody else' });

    expect(joined).toMatchObject({
      joined: true,
      name: 'Coach Andy',
      tier: 0,
      rank: 1,
      rows: [{ name: 'Coach Andy', score: 0, you: true }],
    });
    expect(again).toMatchObject({ name: 'Coach Andy' });
    expect(
      await db.leagueMember.count({ where: { organizationId: org } })
    ).toBe(1);
  });

  it('counts a day once, whatever was posted on it', async () => {
    const org = await member('Andy');
    await post(org, at(0, 9));
    await post(org, at(0, 18));
    await post(org, at(2, 9));

    const mine = await league(org, at(2));

    expect(mine.rows[0]).toEqual({
      name: 'Andy',
      days: [true, false, true, false, false, false, false],
      score: 2,
      you: true,
    });
    expect(mine.week).toEqual({
      start: week.format('YYYY-MM-DD'),
      endsAt: week.add(7, 'day').toISOString(),
      today: 2,
    });
  });

  it('does not count what is no post, is not out yet or was dated back', async () => {
    const org = await member('Andy');
    const real = await post(org, at(0));
    await post(org, at(1), { state: 'DRAFT' });
    await post(org, at(1), { state: 'ERROR', releaseId: null });
    await post(org, at(1), { releaseId: 'missing' });
    await post(org, at(1), { deletedAt: new Date() });
    await post(org, at(1), { parentPostId: real.id });
    // scheduled for tomorrow
    await post(org, at(3));
    // made on Wednesday with Tuesday's date
    await post(org, at(1), { createdAt: at(2).toDate() });

    expect((await league(org, at(2))).rows[0].days).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it('ranks by days posted, and by who joined first when equal', async () => {
    const first = await member('First', at(0, 1));
    const second = await member('Second', at(0, 2));
    const third = await member('Third', at(0, 3));
    // only one of them ever opens the League
    await post(third, at(0, 5));
    await post(third, at(1, 5));
    await post(second, at(1, 5));

    const board = await league(second, at(2));

    expect(board.rows.map((row) => [row.name, row.score, row.you])).toEqual([
      ['Third', 2, false],
      ['Second', 1, true],
      ['First', 0, false],
    ]);
    expect(board.rank).toBe(2);
    // the board gives away no workspace
    expect(JSON.stringify(board)).not.toContain(first);
  });

  it('says where the member goes if the week ended now', async () => {
    const org = await member('Andy');
    // nobody is below the first tier, so no posts there is not a move down
    expect((await league(org, at(0))).move).toBe('stay');

    await post(org, at(0));
    await post(org, at(1));
    expect((await league(org, at(1))).move).toBe('stay');

    await post(org, at(2));
    expect((await league(org, at(2))).move).toBe('up');
  });

  it('moves up after a good week, stays after a weak one, and down after none', async () => {
    const strong = await member('Strong');
    const weak = await member('Weak');
    const silent = await member('Silent');
    for (const org of [strong, weak, silent]) await league(org, at(0));
    for (const day of [0, 1, 2]) await post(strong, at(day));
    await post(weak, at(0));

    const next = (org: string, weeks: number) => league(org, at(7 * weeks + 1));
    expect((await next(strong, 1)).tier).toBe(1);
    expect((await next(weak, 1)).tier).toBe(0);
    expect((await next(silent, 1)).tier).toBe(0);

    // the strong one posts nothing in the second week
    expect((await next(strong, 2)).tier).toBe(0);
  });

  it('moves down a member who skipped a whole week', async () => {
    const org = await member('Andy');
    await league(org, at(0));
    for (const day of [0, 1, 2]) await post(org, at(day));
    expect((await league(org, at(8))).tier).toBe(1);
    for (const day of [7, 8, 9]) await post(org, at(day));
    expect((await league(org, at(15))).tier).toBe(2);

    // no post in the third week, and none in the fourth, which nobody opened
    expect((await league(org, at(29))).tier).toBe(0);
  });

  it('keeps the tier of a member who posted in a week nobody opened', async () => {
    const org = await member('Andy');
    await league(org, at(0));
    for (const day of [0, 1, 2]) await post(org, at(day));
    expect((await league(org, at(8))).tier).toBe(1);
    for (const day of [7, 8, 9, 15]) await post(org, at(day));

    // the second week ended well, the third had one post and no visit
    expect((await league(org, at(22))).tier).toBe(2);
  });

  it('leaves a removed workspace off the board', async () => {
    const stays = await member('Stays');
    const removed = await member('Removed');
    await league(stays, at(0));
    await db.organization.update({
      where: { id: removed },
      data: { deletedAt: new Date() },
    });

    expect((await league(stays, at(0))).rows.map((row) => row.name)).toEqual([
      'Stays',
    ]);
  });

  it('moves up only the first five of a group', async () => {
    const orgs = [];
    for (let index = 0; index < 6; index++) {
      const org = await member(
        `Member ${index}`,
        at(0, 1).add(index, 'minute')
      );
      orgs.push(org);
      await league(org, at(0, 3));
      for (const day of [0, 1, 2]) await post(org, at(day));
    }

    const tiers = [];
    for (const org of orgs) tiers.push((await league(org, at(8))).tier);

    expect(tiers).toEqual([1, 1, 1, 1, 1, 0]);
  });

  it('seats 30 in a group and opens the next one', async () => {
    const orgs = [];
    for (let index = 0; index < 31; index++) {
      orgs.push(await member(`Member ${index}`));
    }

    await Promise.all(orgs.map((org) => league(org, at(0))));

    const seats = await db.leagueWeek.groupBy({
      by: ['group'],
      where: { week: week.format('YYYY-MM-DD') },
      _count: { _all: true },
      orderBy: { group: 'asc' },
    });
    expect(seats.map((group) => group._count._all)).toEqual([30, 1]);
  });

  it('seats a new member with the friend who invited them', async () => {
    for (let index = 0; index < 30; index++) {
      await league(await member(`Member ${index}`), at(0));
    }
    const inviter = await member('Inviter');
    await league(inviter, at(0));
    for (let index = 0; index < 3; index++) {
      await league(await member(`Later ${index}`), at(0));
    }
    // the first group is full, the second is where the inviter sits
    await db.leagueWeek.updateMany({
      where: {
        week: week.format('YYYY-MM-DD'),
        member: { name: { startsWith: 'Later' } },
      },
      data: { group: 2 },
    });
    const friend = await member('Friend', at(0, 2), inviter);

    const board = await league(friend, at(0));

    expect(board.rows.map((row) => row.name).sort()).toEqual([
      'Friend',
      'Inviter',
    ]);
    // and the inviter sees the friend
    expect((await league(inviter, at(0))).rows).toHaveLength(2);
  });

  it('counts a streak up to today and keeps it until the day is over', async () => {
    const org = await member('Andy');
    for (const day of [-9, -8, -7, -6, -3, -2, -1]) await post(org, at(day));

    expect((await league(org, at(0))).streak).toEqual({
      current: 3,
      best: 4,
      postedToday: false,
    });

    await post(org, at(0, 10));
    expect((await league(org, at(0))).streak).toEqual({
      current: 4,
      best: 4,
      postedToday: true,
    });

    // a day without a post ends it
    expect((await league(org, at(2))).streak).toMatchObject({
      current: 0,
      best: 4,
    });
  });

  it('renames a member, and leaving takes it off the board', async () => {
    const stays = await member('Stays', at(0, 1));
    const leaves = await member('Leaves', at(0, 2));
    await league(stays, at(0));
    await league(leaves, at(0));

    await service.rename(leaves, { name: 'Renamed' });
    expect((await league(stays, at(0))).rows.map((row) => row.name)).toEqual([
      'Stays',
      'Renamed',
    ]);

    expect(await service.leave(leaves)).toEqual({ joined: false });
    expect((await league(stays, at(0))).rows.map((row) => row.name)).toEqual([
      'Stays',
    ]);
    expect(await service.getLeague(leaves)).toEqual({ joined: false });
  });
});
