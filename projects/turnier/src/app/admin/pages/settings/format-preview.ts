import { firstKoRound, roundName } from '../../../tournament/tournament-view';

export interface StageDraft {
  /** documentId; missing for a stage that is not saved yet. */
  id?: string;
  name: string;
  type: 'groups' | 'knockout';
  groupCount: number;
  doubleRoundRobin: boolean;
  advancePerGroup: number;
  advanceBest: number;
  /** Last place a KO stage plays out (0 = only the final, 4 = Spiel um Platz 3, 8 = also 5 and 7 …). */
  placeUntil: number;
}

export interface PlacementOption {
  place: number;
  /** "Spiel um Platz 5" */
  label: string;
  /** Who plays for it: "Verlierer Viertelfinale", "3. der Gruppen". */
  hint: string;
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

interface KnockoutGames {
  matches: number;
  options: PlacementOption[];
}

/**
 * One block of places as Strapi's `bracket()` (structure.js) builds it, counting only: the losers of each round
 * play for the places below the winners; blocks whose best place is beyond `until` are left out.
 */
function placementBlock(
  teams: number,
  base: number,
  until: number,
  hint: string,
  result: KnockoutGames
) {
  if (teams < 2 || base > until) return;
  let slots = 2 ** Math.ceil(Math.log2(teams));
  let alive = teams;
  while (slots > 1) {
    const count = slots / 2;
    // Byes: of `count` pairings only `alive - count` are real matches.
    const played = alive - count;
    result.matches += played;
    if (count === 1 && base > 1 && played === 1) {
      result.options.push({ place: base, label: `Spiel um Platz ${base}`, hint });
    }
    placementBlock(
      played,
      base + count,
      until,
      base === 1 ? `Verlierer ${roundName(count)}` : hint,
      result
    );
    alive = count;
    slots = count;
  }
}

/** Group sizes of a group stage: `groups` groups, the first `large` of them one team bigger. */
const groupSizes = (stage: StageDraft, teams: number) => {
  const groups = Math.max(1, Math.min(stage.groupCount || 1, Math.floor(teams / 2)));
  return { groups, small: Math.floor(teams / groups), large: teams % groups };
};

/**
 * Matches of a KO stage with its placement games: the main bracket, the blocks of its losers and, after a group
 * stage without "best thirds", one block per rank of the teams that are out (3. der Gruppen, 4. …), each game
 * down to place `until` (Infinity lists every possible game).
 */
function knockoutGames(
  entrants: number,
  previous: StageDraft | null,
  teams: number,
  until: number
): KnockoutGames {
  const result: KnockoutGames = { matches: 0, options: [] };
  placementBlock(entrants, 1, Math.max(2, until), '', result);
  if (previous?.type === 'groups' && !previous.advanceBest) {
    const { groups, small, large } = groupSizes(previous, teams);
    let base = entrants + 1;
    for (let rank = (previous.advancePerGroup || 1) + 1; rank <= small + (large ? 1 : 0); rank++) {
      const count = rank <= small ? groups : large;
      placementBlock(count, base, Math.max(2, until), `${rank}. der Gruppen`, result);
      base += count;
    }
  }
  result.options.sort((a, b) => a.place - b.place);
  return result;
}

/** Teams after the stages before the KO stage at `index`, and that stage's predecessor. */
function knockoutEntrants(stages: StageDraft[], index: number, teams: number) {
  const previous = index > 0 ? stages[index - 1] : null;
  if (previous?.type !== 'groups') return { entrants: teams, previous };
  const { groups } = groupSizes(previous, teams);
  return {
    entrants: Math.min(
      teams,
      groups * (previous.advancePerGroup || 1) + (previous.advanceBest || 0)
    ),
    previous,
  };
}

/** The placement games the KO stage at `index` can play with `teams` teams. */
export function placementOptions(
  stages: StageDraft[],
  index: number,
  teams: number
): PlacementOption[] {
  const { entrants, previous } = knockoutEntrants(stages, index, teams);
  return entrants < 2 ? [] : knockoutGames(entrants, previous, teams, Infinity).options;
}

/**
 * Team count for the options while no teams are entered yet: the KO teams plus two eliminated ranks per group
 * after a group stage, otherwise 8.
 */
export function assumedTeams(stages: StageDraft[]): number {
  const groups = stages.find((stage) => stage.type === 'groups');
  if (!groups || stages.length === 1) return 8;
  return Math.max(2, groups.groupCount || 1) * ((groups.advancePerGroup || 1) + 2);
}

/**
 * Estimate for the format step ("31 Spiele · ca. 7 h 10 min"), mirroring the Strapi plan: round robin in each
 * group, then a single-elimination bracket (byes fill it up to a power of two) with the selected placement games. The time assumes every field is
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

  for (const [index, stage] of stages.entries()) {
    if (stage.type === 'groups') {
      const { groups, small, large } = groupSizes(stage, teams);
      matches +=
        large * roundRobinMatches(small + 1, stage.doubleRoundRobin) +
        (groups - large) * roundRobinMatches(small, stage.doubleRoundRobin);
      groupSize = large ? `${small}–${small + 1}` : String(small);
      entrants = Math.min(teams, groups * (stage.advancePerGroup || 1) + (stage.advanceBest || 0));
    } else {
      if (entrants < 2) continue;
      const previous = index > 0 ? stages[index - 1] : null;
      matches += knockoutGames(entrants, previous, teams, stage.placeUntil ?? 0).matches;
      knockoutTeams = entrants;
      knockoutStart = firstKoRound(entrants);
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
