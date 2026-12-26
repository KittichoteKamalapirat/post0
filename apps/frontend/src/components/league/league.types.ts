export interface LeagueRow {
  name: string;
  // Monday to Sunday (UTC): a post went out that day
  days: boolean[];
  score: number;
  you: boolean;
}

export interface JoinedLeague {
  joined: true;
  name: string;
  // 0 is the first tier
  tier: number;
  tiers: number;
  week: { start: string; endsAt: string; today: number };
  rank: number;
  // where the member goes if the week ended now
  move: 'up' | 'stay' | 'down';
  moveUp: { places: number; days: number };
  streak: { current: number; best: number; postedToday: boolean };
  rows: LeagueRow[];
}

export type LeagueState = { joined: false } | JoinedLeague;
