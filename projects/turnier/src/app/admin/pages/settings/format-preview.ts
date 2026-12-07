import { roundName } from '../../../tournament/tournament-view';

export interface StageDraft {
  /** documentId; missing for a stage that is not saved yet. */
  id?: string;
  name: string;
  type: 'groups' | 'knockout';
  groupCount: number;
  doubleRoundRobin: boolean;
  advancePerGroup: number;
  advanceBest: number;
  thirdPlace: boolean;
}

export interface FormatPreview {
  matches: number;
  /** Teams per group, e.g. "4" or "3–4". */
  groupSize: string | null;
  /** Teams in the KO stage and its first round ("Viertelfinale"). */
  knockoutTeams: number | null;
  knockoutStart: string | null;
  /** Playing time from the first kick-off to the end of the last match. */
  minutes: number;
}

const roundRobinMatches = (teams: number, double: boolean) =>
  ((teams * (teams - 1)) / 2) * (double ? 2 : 1);

/**
 * Estimate for the format step ("31 Spiele · ca. 7 h 10 min"), mirroring the Strapi plan: round robin in each
 * group, then a single-elimination bracket (byes fill it up to a power of two). The time assumes every field is
 * busy in every slot, so it is the shortest possible day.
 */
export function formatPreview(
  stages: StageDraft[],
  teams: number,
  options: { fields: number; matchMinutes: number; breakMinutes: number }
): FormatPreview | null {
  if (teams < 2 || !stages.length) return null;
  let matches = 0;
  let groupSize: string | null = null;
  let knockoutTeams: number | null = null;
  let knockoutStart: string | null = null;
  let entrants = teams;

  for (const stage of stages) {
    if (stage.type === 'groups') {
      const groups = Math.max(1, Math.min(stage.groupCount || 1, Math.floor(teams / 2)));
      const small = Math.floor(teams / groups);
      const large = teams % groups;
      matches +=
        large * roundRobinMatches(small + 1, stage.doubleRoundRobin) +
        (groups - large) * roundRobinMatches(small, stage.doubleRoundRobin);
      groupSize = large ? `${small}–${small + 1}` : String(small);
      entrants = Math.min(teams, groups * (stage.advancePerGroup || 1) + (stage.advanceBest || 0));
    } else {
      if (entrants < 2) continue;
      const size = 2 ** Math.ceil(Math.log2(entrants));
      matches += entrants - 1 + (stage.thirdPlace && entrants >= 4 ? 1 : 0);
      knockoutTeams = entrants;
      knockoutStart = roundName(size / 2);
    }
  }

  const fields = Math.max(1, options.fields);
  const slots = Math.ceil(matches / fields);
  const minutes = slots * options.matchMinutes + Math.max(0, slots - 1) * options.breakMinutes;
  return { matches, groupSize, knockoutTeams, knockoutStart, minutes };
}

/** "7 h 10 min", "45 min" */
export function durationText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** Slug of a name, like the Strapi default ("Hallenturnier 2027" → "hallenturnier-2027"). */
export function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** A key for a new event type from its label ("Gelbe Karte" → "gelbeKarte"), unique among `taken`. */
export function eventKey(label: string, taken: string[]) {
  const words = slugify(label).split('-').filter(Boolean);
  const base =
    words.map((word, index) => (index ? word[0].toUpperCase() + word.slice(1) : word)).join('') ||
    'ereignis';
  let key = base;
  for (let n = 2; taken.includes(key); n++) key = `${base}${n}`;
  return key;
}
