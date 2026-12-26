import { HttpException, Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { LeagueRepository } from '@post0/nestjs-libraries/database/prisma/league/league.repository';
import { JoinLeagueDto } from '@post0/nestjs-libraries/dtos/league/league.dto';

dayjs.extend(utc);

// Bronze, Silver, Gold and Diamond. Everybody starts in the first.
export const LEAGUE_TIERS = 4;
// At the end of a week the first five of a group move up a tier, if they
// posted on at least three of its days. Who did not post at all moves down,
// and so does who skipped a whole week.
const MOVE_UP_PLACES = 5;
const MOVE_UP_DAYS = 3;
// A streak is looked for in the last year of posts
const STREAK_DAYS = 366;
// Away for longer than this starts again in the first tier
const MAX_GAP_WEEKS = 12;
const DAY = 'YYYY-MM-DD';

type Day = dayjs.Dayjs;
type Place = { week: string; tier: number; group: number };
type Member = NonNullable<Awaited<ReturnType<LeagueRepository['getMember']>>>;
type Published = Awaited<ReturnType<LeagueRepository['getPublished']>>;

// Weeks and days are UTC for everybody, so one group shares one deadline
const mondayOf = (date: Day) =>
  date.startOf('day').subtract((date.day() + 6) % 7, 'day');

// The days each workspace posted on. A post made after its day was over (a
// past date typed in afterwards) does not fill that day.
const postedDays = (published: Published) => {
  const days = new Map<string, Set<string>>();
  for (const post of published) {
    const day = dayjs.utc(post.publishDate);
    if (dayjs.utc(post.createdAt).isAfter(day.endOf('day'))) {
      continue;
    }
    days.set(
      post.organizationId,
      (days.get(post.organizationId) || new Set()).add(day.format(DAY))
    );
  }
  return days;
};

const moveOf = (place: number, score: number) =>
  score === 0
    ? ('down' as const)
    : place <= MOVE_UP_PLACES && score >= MOVE_UP_DAYS
    ? ('up' as const)
    : ('stay' as const);

const tierAfter = (tier: number, move: ReturnType<typeof moveOf>) =>
  Math.min(
    LEAGUE_TIERS - 1,
    Math.max(0, tier + (move === 'up' ? 1 : move === 'down' ? -1 : 0))
  );

@Injectable()
export class LeagueService {
  constructor(private _leagueRepository: LeagueRepository) {}

  private assertEnabled() {
    if (process.env.POST0_LEAGUE_ENABLED !== 'true') {
      throw new HttpException('Not found', 404);
    }
  }

  // A group in one week, first place first. Equal points: who joined the
  // League first stands higher.
  private async board(place: Place, now: Day) {
    const start = dayjs.utc(place.week);
    const end = start.add(7, 'day').subtract(1, 'millisecond');
    const members = (
      await this._leagueRepository.getGroup(place.week, place.tier, place.group)
    ).map((seat) => seat.member);
    const days = postedDays(
      await this._leagueRepository.getPublished(
        members.map((member) => member.organizationId),
        start.toDate(),
        (now.isBefore(end) ? now : end).toDate()
      )
    );

    return members
      .map((member) => {
        const posted = days.get(member.organizationId);
        const week = Array.from(
          { length: 7 },
          (_, day) => !!posted?.has(start.add(day, 'day').format(DAY))
        );
        return {
          organizationId: member.organizationId,
          name: member.name,
          joinedAt: member.createdAt,
          days: week,
          score: week.filter(Boolean).length,
        };
      })
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.joinedAt.getTime() - b.joinedAt.getTime() ||
          a.name.localeCompare(b.name)
      );
  }

  // The member's seat this week. A first seat is in the first tier. After
  // that the tier follows from how the week before ended.
  private async place(member: Member, now: Day) {
    const week = mondayOf(now).format(DAY);
    const placed = await this._leagueRepository.getWeek(member.id, week);
    if (placed) {
      return placed;
    }

    const before = await this._leagueRepository.getWeekBefore(member.id, week);
    let tier = 0;
    if (before) {
      const rows = await this.board(before, now);
      const index = rows.findIndex(
        (row) => row.organizationId === member.organizationId
      );
      tier = tierAfter(
        before.tier,
        index < 0 ? 'stay' : moveOf(index + 1, rows[index].score)
      );
      tier = await this.afterGap(
        member.organizationId,
        tier,
        before.week,
        week
      );
    }

    return this._leagueRepository.placeInWeek(
      member.id,
      week,
      tier,
      await this._leagueRepository.getFriends(
        member.organizationId,
        member.organization.referredById
      )
    );
  }

  // The weeks between two seats, in which nobody opened the League and so
  // nobody was seated. Who posted in such a week keeps the tier, and a week
  // without a post costs one.
  private async afterGap(
    organizationId: string,
    tier: number,
    lastWeek: string,
    week: string
  ) {
    const from = dayjs.utc(lastWeek).add(7, 'day');
    const weeks = dayjs.utc(week).diff(from, 'week');
    if (weeks <= 0 || tier === 0) {
      return tier;
    }
    if (weeks > MAX_GAP_WEEKS) {
      return 0;
    }

    const days =
      postedDays(
        await this._leagueRepository.getPublished(
          [organizationId],
          from.toDate(),
          dayjs.utc(week).subtract(1, 'millisecond').toDate()
        )
      ).get(organizationId) || new Set<string>();
    let left = tier;
    for (let gap = 0; gap < weeks; gap++) {
      const posted = Array.from({ length: 7 }, (_, day) =>
        from.add(gap * 7 + day, 'day').format(DAY)
      ).some((day) => days.has(day));
      left = posted ? left : tierAfter(left, 'down');
    }
    return left;
  }

  // Days in a row with a post, up to today. A day that is not over does not
  // break the streak yet.
  private async streak(organizationId: string, now: Day) {
    const days =
      postedDays(
        await this._leagueRepository.getPublished(
          [organizationId],
          now.startOf('day').subtract(STREAK_DAYS, 'day').toDate(),
          now.toDate()
        )
      ).get(organizationId) || new Set<string>();
    const posted = (daysAgo: number) =>
      days.has(now.subtract(daysAgo, 'day').format(DAY));

    let best = 0;
    let run = 0;
    for (let daysAgo = STREAK_DAYS; daysAgo >= 0; daysAgo--) {
      run = posted(daysAgo) ? run + 1 : 0;
      best = Math.max(best, run);
    }
    const postedToday = posted(0);
    let current = 0;
    for (let daysAgo = postedToday ? 0 : 1; posted(daysAgo); daysAgo++) {
      current++;
    }
    return { current, best, postedToday };
  }

  async getLeague(organizationId: string, now = dayjs.utc()) {
    this.assertEnabled();
    const member = await this._leagueRepository.getMember(organizationId);
    if (!member) {
      return { joined: false as const };
    }

    const place = await this.place(member, now);
    // A member who posts and never opens the League still plays: a visit
    // seats some of the ones who have no seat this week. One who left in the
    // meantime must not cost the visitor the page.
    for (const other of await this._leagueRepository.getUnseated(place.week)) {
      await this.place(other, now).catch((error) =>
        console.error(`Could not seat League member ${other.id}:`, error)
      );
    }
    const [rows, streak] = await Promise.all([
      this.board(place, now),
      this.streak(organizationId, now),
    ]);
    const rank =
      rows.findIndex((row) => row.organizationId === organizationId) + 1;
    // left from another tab while this was loading
    if (!rank) {
      return { joined: false as const };
    }
    const move = moveOf(rank, rows[rank - 1].score);

    return {
      joined: true as const,
      name: member.name,
      tier: place.tier,
      tiers: LEAGUE_TIERS,
      week: {
        start: place.week,
        endsAt: dayjs.utc(place.week).add(7, 'day').toISOString(),
        // 0 is Monday
        today: now.diff(dayjs.utc(place.week), 'day'),
      },
      rank,
      // where the member would go if the week ended now
      move:
        tierAfter(place.tier, move) === place.tier ? ('stay' as const) : move,
      moveUp: { places: MOVE_UP_PLACES, days: MOVE_UP_DAYS },
      streak,
      // the other members see a name and its days, never the workspace
      rows: rows.map((row) => ({
        name: row.name,
        days: row.days,
        score: row.score,
        you: row.organizationId === organizationId,
      })),
    };
  }

  async join(organizationId: string, body: JoinLeagueDto) {
    this.assertEnabled();
    await this._leagueRepository.join(organizationId, body.name);
    return this.getLeague(organizationId);
  }

  async rename(organizationId: string, body: JoinLeagueDto) {
    this.assertEnabled();
    await this._leagueRepository.rename(organizationId, body.name);
    return this.getLeague(organizationId);
  }

  async leave(organizationId: string) {
    this.assertEnabled();
    await this._leagueRepository.leave(organizationId);
    return { joined: false as const };
  }
}
