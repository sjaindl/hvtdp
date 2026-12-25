import {
  CanteenDisplay,
  EventType,
  Scoring,
  Sport,
  Tiebreaker,
  TimelineItem,
  TournamentStatus,
} from '../../../tournament/tournament.model';
import { AdminSnapshot, ClubEventSummary, SportPreset } from '../../admin.model';
import { WizardStep } from '../../ui/wizard-steps/wizard-steps';
import { StageDraft } from './format-preview';
import { withFixedFields } from './scoring/event-rules';

export type Step = WizardStep;
export { SETTING_STEPS, WIZARD_STEPS as STEPS } from '../../ui/wizard-steps/wizard-steps';

/** The settings form: a plain object edited in place with ngModel by the step components. */
export interface Draft {
  name: string;
  slug: string;
  sport: Sport;
  status: TournamentStatus;
  date: string;
  /** "09:30" */
  startTime: string;
  venue: string;
  lead: string;
  description: string;
  livestreamUrl: string;
  fields: { name: string }[];
  matchDuration: number;
  breakDuration: number;
  halves: boolean;
  halftimeBreak: number;
  lastMinuteWarning: boolean;
  canteen: boolean;
  canteenDisplay: CanteenDisplay;
  canteenCurrency: string;
  usePots: boolean;
  /** Teams the format is planned for; null: the entered teams (or an assumption while there are none). */
  plannedTeams: number | null;
  clubEvent: string;
  scoring: Scoring;
  tiebreakers: Tiebreaker[];
  eventTypes: EventType[];
  timeline: TimelineItem[];
  stages: StageDraft[];
}

/** A new tournament starts without stages; "Stufe hinzufügen" adds these. */
export const NEW_GROUP_STAGE: StageDraft = {
  name: 'Gruppenphase',
  type: 'groups',
  groupCount: 2,
  doubleRoundRobin: false,
  advancePerGroup: 2,
  advanceBest: 0,
  placements: [],
  placementMode: 'bracket',
};

export const NEW_KNOCKOUT_STAGE: StageDraft = {
  name: 'KO-Phase',
  type: 'knockout',
  groupCount: 1,
  doubleRoundRobin: false,
  advancePerGroup: 0,
  advanceBest: 0,
  placements: [],
  placementMode: 'bracket',
};

export const clone = <T>(value: T): T => structuredClone(value);

export function emptyDraft(sport: Sport, preset: SportPreset | undefined): Draft {
  return {
    name: '',
    slug: '',
    sport,
    status: 'draft',
    date: '',
    startTime: '09:00',
    venue: '',
    lead: '',
    description: '',
    livestreamUrl: '',
    fields: [{ name: 'Feld 1' }],
    matchDuration: 10,
    breakDuration: 2,
    halves: false,
    halftimeBreak: 2,
    lastMinuteWarning: false,
    canteen: false,
    canteenDisplay: 'amounts',
    canteenCurrency: 'EUR',
    usePots: true,
    plannedTeams: null,
    clubEvent: '',
    scoring: clone(
      preset?.scoring ?? {
        pointsWin: 3,
        pointsDraw: 1,
        pointsLoss: 0,
        drawsAllowed: true,
        scoreUnit: 'Tore',
        setsMode: false,
      }
    ),
    tiebreakers: clone(preset?.tiebreakers ?? ['diff', 'scored', 'headToHead', 'lots']),
    eventTypes: clone(preset?.eventTypes ?? []).map(withFixedFields),
    timeline: [],
    stages: [],
  };
}

export function draftOf(snapshot: AdminSnapshot, clubEvents: ClubEventSummary[]): Draft {
  const { tournament } = snapshot;
  return {
    name: tournament.name,
    slug: tournament.slug,
    sport: tournament.sport,
    status: tournament.status,
    date: tournament.date ?? '',
    startTime: tournament.startTime?.slice(0, 5) ?? '',
    venue: tournament.venue ?? '',
    lead: tournament.lead ?? '',
    description: tournament.description ?? '',
    livestreamUrl: tournament.livestreamUrl ?? '',
    fields: tournament.fields.map((name) => ({ name })),
    matchDuration: tournament.matchDuration ?? 10,
    breakDuration: tournament.breakDuration ?? 2,
    halves: tournament.halves ?? false,
    halftimeBreak: tournament.halftimeBreak ?? 2,
    lastMinuteWarning: tournament.lastMinuteWarning ?? false,
    canteen: tournament.canteen ?? false,
    canteenDisplay: tournament.canteenDisplay ?? 'amounts',
    canteenCurrency: tournament.canteenCurrency ?? 'EUR',
    usePots: tournament.usePots !== false,
    plannedTeams: tournament.plannedTeams ?? null,
    clubEvent:
      clubEvents.find((event) => event.slug === tournament.clubEvent?.slug)?.documentId ?? '',
    scoring: clone(tournament.scoring),
    tiebreakers: clone(tournament.tiebreakers),
    eventTypes: clone(tournament.eventTypes).map(withFixedFields),
    timeline: clone(tournament.timeline),
    stages: snapshot.stages.map((stage) => ({
      id: stage.id,
      name: stage.name,
      type: stage.type,
      groupCount: stage.groupCount ?? 1,
      doubleRoundRobin: stage.doubleRoundRobin ?? false,
      advancePerGroup: stage.advancePerGroup ?? 2,
      advanceBest: stage.advanceBest ?? 0,
      placements: stage.placements ?? [],
      placementMode: stage.placementMode ?? 'bracket',
    })),
  };
}
