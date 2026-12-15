import { EventType } from '../../../../tournament/tournament.model';

type FixedFields = Partial<Pick<EventType, 'effect' | 'penaltyPoints'>>;

/**
 * Fields of the well-known event types (keys of the sport templates) that never make sense to change: a goal
 * counts for the own team, an own goal for the opponent, neither costs fair-play points, and cards don't
 * change the result. The form doesn't show them.
 */
export const FIXED_EVENT_FIELDS: Record<string, FixedFields> = {
  goal: { effect: 'goal', penaltyPoints: 0 },
  ownGoal: { effect: 'ownGoal', penaltyPoints: 0 },
  yellow: { effect: 'none' },
  blue: { effect: 'none' },
  yellowRed: { effect: 'none' },
  red: { effect: 'none' },
};

export function fixedFields(type: EventType): FixedFields {
  return FIXED_EVENT_FIELDS[type.key] ?? {};
}

/** The type with its fixed fields applied (older tournaments may hold other values). */
export function withFixedFields(type: EventType): EventType {
  return { ...type, ...fixedFields(type) };
}
