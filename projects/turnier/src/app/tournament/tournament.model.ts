/**
 * The tournament snapshot of `GET /api/tournaments/:slug/live` (Strapi repo: src/utils/tournament/repository.js,
 * `snapshot`). Ids are Strapi documentIds; tables, KO teams and statistics are computed on the server.
 */
import type { TournamentStatus } from '@hvtdp/shared/tournament';

export type { TournamentStatus };
export type Sport = 'football' | 'darts' | 'boccia' | 'other';
export type MatchStatus = 'scheduled' | 'live' | 'finished';
export type Side = 'home' | 'away';
export type Tiebreaker =
  'points' | 'diff' | 'scored' | 'headToHead' | 'wins' | 'legs' | 'fairPlay' | 'lots';

export interface Scoring {
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
  drawsAllowed: boolean;
  /** "Tore", "Sätze", "Punkte" … */
  scoreUnit: string;
  /** Darts: the score counts sets, `sets` holds the legs of each set. */
  setsMode: boolean;
}

export interface EventType {
  key: string;
  label: string;
  /** Material icon name. */
  icon: string | null;
  color: string | null;
  effect: 'goal' | 'ownGoal' | 'none';
  /** Statistic category, e.g. "Torschützen", "Karten". */
  stat: string | null;
  penaltyPoints: number | null;
}

export interface TimelineItem {
  time: string | null;
  title: string;
  text: string | null;
}

export interface Tournament {
  id: string;
  slug: string;
  name: string;
  sport: Sport;
  status: TournamentStatus;
  /** "2027-01-16" */
  date: string | null;
  /** "09:00:00.000" */
  startTime: string | null;
  venue: string | null;
  lead: string | null;
  /** Markdown. */
  description: string | null;
  image: string | null;
  livestreamUrl: string | null;
  fields: string[];
  /** Playing time of a match in minutes (both halves together); a match may override it (`Match.duration`). */
  matchDuration: number | null;
  breakDuration: number | null;
  /** Played in two halves with `halftimeBreak` minutes in between. */
  halves: boolean;
  halftimeBreak: number;
  /** Alarm in the live entry when the last minute of a match starts. */
  lastMinuteWarning: boolean;
  /** Kantinenwertung: on/off, what the public sees, and the currency of all amounts (ISO code, "EUR"). */
  canteen: boolean;
  canteenDisplay: CanteenDisplay;
  canteenCurrency: string;
  usePots: boolean | null;
  /** Teams the format is planned for (the admin's format step), null when not set. */
  plannedTeams: number | null;
  scoring: Scoring;
  tiebreakers: Tiebreaker[];
  eventTypes: EventType[];
  timeline: TimelineItem[];
  clubEvent: { slug: string; title: string } | null;
}

export interface Player {
  name: string;
  number: number | null;
}

export interface Team {
  id: string;
  name: string;
  shortName: string | null;
  pot: number | null;
  players: Player[];
}

export interface TableRow {
  rank: number;
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  diff: number;
  points: number;
  legsFor: number;
  legsAgainst: number;
  fairPlay: number;
  /** Only in the "best of rank" table. */
  group?: string;
}

export interface GroupTable {
  id: string;
  name: string;
  complete: boolean;
  rows: TableRow[];
  /** Group of a second group stage before its teams are known: its places ("1. Gruppe A"). */
  placeholders: string[] | null;
  /** Admin only, second group stage: every place with its team so far. */
  places?: GroupPlaceInfo[];
}

/** A place of a second group stage: its team or placeholder; `manual` after a change, `bye` for a Freilos. */
export interface GroupPlaceInfo {
  team: string | null;
  label: string;
  manual?: boolean;
  bye?: boolean;
}

/** One lot: the team and the group index (null in a KO-only draw, where the order is the seeding). */
export interface DrawLot {
  team: string;
  group: number | null;
}

export interface DrawState {
  mode: 'live' | 'instant';
  total: number;
  revealed: number;
  confirmed: boolean;
  /** Publicly only the revealed lots. */
  sequence: DrawLot[];
}

export type PlacementMode = 'bracket' | 'ranked';

export interface Stage {
  id: string;
  name: string;
  type: 'groups' | 'knockout';
  order: number;
  groupCount: number | null;
  doubleRoundRobin: boolean | null;
  advancePerGroup: number | null;
  advanceBest: number | null;
  /** Placement games of a KO stage ("um Platz 3" = 3, …; the final always). */
  placements: number[];
  /** How the losers of a round reach them: a placement round of their own, or ranked by their defeat. */
  placementMode: PlacementMode;
  draw: DrawState | null;
  groups: GroupTable[];
  /** Ranking of the teams placed `rank` in their group ("Beste Dritte"), `count` of them advance. */
  best: { rank: number; count: number; rows: TableRow[] } | null;
}

export interface MatchSide {
  /** Null while a KO placeholder is open. */
  team: string | null;
  /** Team name or the placeholder ("1. Gruppe A", "Sieger Halbfinale 1", "Freilos"). */
  label: string;
  /** KO: no opponent here (Freilos), the other side goes through without playing. */
  bye?: boolean;
  /** KO: the admin changed this slot after the draw (swap, other team, Freilos). */
  manual?: boolean;
}

export interface MatchEvent {
  id: number;
  type: string;
  side: Side;
  player: string | null;
  minute: number | null;
}

export interface Match {
  id: string;
  key: string;
  stage: string;
  group: string | null;
  round: number | null;
  slot: number | null;
  /** Placement game: the best place of its block (3 = Spiel um Platz 3, 5 = Platzierung 5–8 …); null in the main bracket. */
  place: number | null;
  /** Own playing time in minutes (e.g. a longer final); null = the tournament's `matchDuration`. */
  duration: number | null;
  roundName: string | null;
  label: string | null;
  home: MatchSide;
  away: MatchSide;
  /** KO: the side that goes through without playing because the other one is a Freilos. */
  walkover?: Side | null;
  scheduledAt: string | null;
  field: string | null;
  status: MatchStatus;
  homeScore: number | null;
  awayScore: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  sets: { home: number; away: number }[] | null;
  events: MatchEvent[];
  /** Running time = elapsed (s) + now − startedAt. */
  clock: { startedAt: string | null; elapsed: number };
}

export interface StatLeaderRow {
  player: string | null;
  team: string;
  value: number;
  byType: Record<string, number>;
}

export interface StatLeaders {
  category: string;
  icon: string | null;
  types: string[];
  rows: StatLeaderRow[];
}

export type TeamRecord =
  | { key: 'mostScored' | 'fewestConceded' | 'fairPlay'; team: string; value: number }
  | { key: 'biggestWin'; match: string; home: string; away: string; value: string };

export interface Stats {
  played: number;
  total: number;
  scoreUnit: string;
  scoreTotal: number;
  perMatch: number;
  leaders: StatLeaders[];
  records: TeamRecord[];
}

/** Public Kantinenwertung: `amounts` with totals, `ranking` only the order, `bars` only each team's share. */
export type CanteenDisplay = 'amounts' | 'ranking' | 'bars';

export interface CanteenRow {
  team: string;
  rank: number;
  total?: number;
  drinks?: number;
  /** Share of the highest total (0–1), `bars` only. */
  share?: number;
}

export interface TournamentSnapshot {
  version: number;
  tournament: Tournament;
  teams: Team[];
  stages: Stage[];
  matches: Match[];
  stats: Stats;
  canteen: { display: CanteenDisplay; rows: CanteenRow[] } | null;
}

/** Entry of the public tournament list (`GET /api/tournaments`, drafts are hidden). */
export interface TournamentSummary {
  documentId: string;
  slug: string;
  name: string;
  sport: Sport;
  status: TournamentStatus;
  date: string | null;
  venue: string | null;
}
