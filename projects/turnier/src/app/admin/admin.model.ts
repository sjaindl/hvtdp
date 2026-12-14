import {
  EventType,
  Scoring,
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
  teams: number;
  matches: number;
  finished: number;
  live: number;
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
  usePots: boolean;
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
  thirdPlace: boolean;
  placeUntil: number;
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

export interface ClubEventSummary {
  documentId: string;
  slug: string;
  title: string;
}
