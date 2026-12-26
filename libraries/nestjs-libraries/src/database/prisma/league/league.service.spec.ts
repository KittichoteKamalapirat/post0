import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { LeagueService } from './league.service';

dayjs.extend(utc);

// Monday
const week = dayjs.utc('2027-01-04');
const at = (day: number, hour = 12) => week.add(day, 'day').add(hour, 'hour');

describe('the League', () => {
  const env = process.env;
  const seat = { week: week.format('YYYY-MM-DD'), tier: 1, group: 0 };
  const member = (organizationId: string, name: string, hour: number) => ({
    id: `member-${organizationId}`,
    organizationId,
    name,
    createdAt: at(0, hour).toDate(),
    organization: { referredById: null as string | null },
  });
  const members = [member('me', 'Me', 2), member('rival', 'Rival', 1)];
  let published: {
    organizationId: string;
    publishDate: Date;
    createdAt: Date;
  }[];
  const post = (organizationId: string, when: dayjs.Dayjs) => ({
    organizationId,
    publishDate: when.toDate(),
    createdAt: when.subtract(1, 'hour').toDate(),
  });
  const repository = {
    getMember: jest.fn(),
    getUnseated: jest.fn(),
    getWeek: jest.fn(),
    getGroup: jest.fn(),
    getPublished: jest.fn(),
    join: jest.fn(),
  };
  const service = new LeagueService(repository as never);

  beforeEach(() => {
    process.env = { ...env, POST0_LEAGUE_ENABLED: 'true' };
    published = [];
    jest.resetAllMocks();
    repository.getMember.mockResolvedValue(members[0]);
    repository.getUnseated.mockResolvedValue([]);
    repository.getWeek.mockResolvedValue(seat);
    repository.getGroup.mockResolvedValue(
      members.map((seated) => ({ member: seated }))
    );
    repository.getPublished.mockImplementation(
      async (organizations: string[], from: Date, to: Date) =>
        published.filter(
          (made) =>
            organizations.includes(made.organizationId) &&
            made.publishDate >= from &&
            made.publishDate <= to
        )
    );
  });
  afterEach(() => {
    process.env = env;
  });

  it('is not found while it is switched off', async () => {
    process.env.POST0_LEAGUE_ENABLED = 'false';

    await expect(service.getLeague('me')).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.join('me', { name: 'Me' })).rejects.toMatchObject({
      status: 404,
    });
    expect(repository.getMember).not.toHaveBeenCalled();
    expect(repository.join).not.toHaveBeenCalled();
  });

  it('shows no board to a workspace that has not joined', async () => {
    repository.getMember.mockResolvedValue(null);

    expect(await service.getLeague('me')).toEqual({ joined: false });
    expect(repository.getGroup).not.toHaveBeenCalled();
  });

  it('puts who posted on more days first, and who joined first on a tie', async () => {
    published = [
      post('me', at(0)),
      post('me', at(0, 20)),
      post('rival', at(1)),
    ];

    const league = await service.getLeague('me', at(2));

    expect(league).toMatchObject({
      joined: true,
      tier: 1,
      rank: 2,
      move: 'stay',
      week: { start: '2027-01-04', today: 2 },
      rows: [
        { name: 'Rival', score: 1, you: false },
        {
          name: 'Me',
          days: [true, false, false, false, false, false, false],
          score: 1,
          you: true,
        },
      ],
    });
    expect(JSON.stringify(league)).not.toContain('rival"');
  });

  it('would move down from a higher tier without a post, and up with three days', async () => {
    expect(await service.getLeague('me', at(2))).toMatchObject({
      move: 'down',
    });

    published = [post('me', at(0)), post('me', at(1)), post('me', at(2))];
    expect(await service.getLeague('me', at(2))).toMatchObject({
      move: 'up',
      rank: 1,
      streak: { current: 3, best: 3, postedToday: true },
    });
  });

  it('seats the members who have not opened the League this week', async () => {
    repository.getUnseated.mockResolvedValue([members[1]]);

    await service.getLeague('me', at(2));

    expect(repository.getWeek).toHaveBeenCalledWith('member-rival', seat.week);
  });

  it('keeps the page when another member cannot be seated', async () => {
    repository.getUnseated.mockResolvedValue([members[1]]);
    repository.getWeek.mockImplementation(async (id: string) => {
      if (id === 'member-rival') throw new Error('Member is gone');
      return seat;
    });
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(await service.getLeague('me', at(2))).toMatchObject({ rank: 2 });
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });
});
