import {
  CanteenDisplay,
  EventType,
  PlacementMode,
  Scoring,
  Side,
  Sport,
  Team,
  Tiebreaker,
  TimelineItem,
  TournamentSnapshot,
  TournamentStatus,
} from '../tournament/tournament.model';

/** `GET /api/tournaments/:documentId/admin`: the live snapshot plus the full draw and the team contacts. */
export interface AdminTeam extends Team {
  contact: string | null;
}

export interface AdminSnapshot extends Omit<TournamentSnapshot, 'teams'> {
  teams: AdminTeam[];
}

/** Entry of `GET /api/tournaments/overview` (drafts too). */
export interface TournamentOverview {
  documentId: string;
  slug: string;
  name: string;
  sport: Sport;
  status: TournamentStatus;
  date: string | null;
  venue: string | null;
  /** Kantinenwertung switched on. */
  canteen: boolean;
  teams: number;
  matches: number;
  finished: number;
  live: number;
}

/** `GET /api/tournaments/canteen`: tournaments with a Kantinenwertung. */
export interface CanteenTournament {
  documentId: string;
  slug: string;
  name: string;
  status: TournamentStatus;
  date: string | null;
}

export interface CanteenDrink {
  id: string;
  name: string;
  /** In the tournament's currency. */
  price: number;
  order: number;
}

export interface CanteenBooking {
  id: string;
  team: string;
  drink: string;
  quantity: number;
  /** Unit price at the time of booking. */
  price: number;
  createdAt: string;
}

export interface CanteenTableRow {
  team: string;
  total: number;
  drinks: number;
  rank: number;
}

/** `GET /api/tournaments/:documentId/canteen` (Kantine and Turnier-Admin). */
export interface CanteenSnapshot {
  /** Change counter of the tournament (announced on its live stream). */
  version: number;
  tournament: {
    id: string;
    slug: string;
    name: string;
    status: TournamentStatus;
    currency: string;
    display: CanteenDisplay;
  };
  teams: { id: string; name: string }[];
  drinks: CanteenDrink[];
  table: CanteenTableRow[];
  /** Latest first (up to 50). */
  bookings: CanteenBooking[];
}

export interface DrinkInput {
  tournament?: string;
  name: string;
  price: number;
  order: number;
}

export interface SportPreset {
  scoring: Scoring;
  tiebreakers: Tiebreaker[];
  eventTypes: EventType[];
}

/** `GET /api/tournaments/presets` */
export interface Presets {
  presets: Record<Sport, SportPreset>;
  tiebreakers: Tiebreaker[];
}

/** Writable fields of a tournament (`PUT /api/tournaments/:documentId`). */
export interface TournamentInput {
  name: string;
  slug: string;
  sport: Sport;
  status: TournamentStatus;
  date: string | null;
  /** "09:30:00.000" */
  startTime: string | null;
  venue: string | null;
  lead: string | null;
  description: string | null;
  livestreamUrl: string | null;
  fields: string[];
  matchDuration: number | null;
  breakDuration: number | null;
  halves: boolean;
  halftimeBreak: number;
  lastMinuteWarning: boolean;
  canteen: boolean;
  canteenDisplay: CanteenDisplay;
  canteenCurrency: string;
  usePots: boolean;
  plannedTeams: number | null;
  scoring: Scoring;
  tiebreakers: Tiebreaker[];
  eventTypes: EventType[];
  timeline: TimelineItem[];
  /** documentId of the linked event (Veranstaltung). */
  clubEvent: string | null;
}

export interface StageInput {
  tournament?: string;
  name: string;
  type: 'groups' | 'knockout';
  order: number;
  groupCount: number;
  doubleRoundRobin: boolean;
  advancePerGroup: number;
  advanceBest: number;
  placements: number[];
  placementMode: PlacementMode;
}

export interface TeamInput {
  tournament?: string;
  name: string;
  shortName: string | null;
  pot: number | null;
  contact: string | null;
  players: { name: string; number: number | null }[];
}

/** Fields of a match the admin changes directly (the score of goal events changes on the server). */
export interface MatchInput {
  status?: 'scheduled' | 'live' | 'finished';
  homeScore?: number | null;
  awayScore?: number | null;
  homePenalties?: number | null;
  awayPenalties?: number | null;
  sets?: { home: number; away: number }[] | null;
  scheduledAt?: string | null;
  field?: string | null;
  /** Own playing time in minutes; null = the tournament's default. */
  duration?: number | null;
}

/** One side of a KO match, for the manual KO changes after the draw. */
export interface KnockoutSlot {
  match: string;
  side: Side;
}

/** A place of a group of the second group stage (Zwischenrunde), for the manual changes before it starts. */
export interface GroupPlace {
  group: string;
  index: number;
}

export interface ClubEventSummary {
  documentId: string;
  slug: string;
  title: string;
}
