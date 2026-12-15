import { firstKoRound, groupName, roundName } from '../../../tournament/tournament-view';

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
  /** Teams per group of the first group stage, e.g. "4" or "3–4". */
  groupSize: string | null;
  /** The same for every stage (null for a KO stage). */
  groupSizes: (string | null)[];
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

interface StageShape {
  stage: StageDraft;
  /** Teams playing in the stage. */
  teams: number;
  /** Teams per group (group stages). */
  sizes: number[];
  /** Teams moving on to the next stage. */
  advancing: number;
}

/** Teams through the stages as the Strapi plan has them: a group stage passes its qualified teams on. */
function stageShapes(stages: StageDraft[], teams: number): StageShape[] {
  let entrants = teams;
  return stages.map((stage) => {
    if (stage.type !== 'groups') return { stage, teams: entrants, sizes: [], advancing: 0 };
    const { groups, small, large } = groupSizes(stage, entrants);
    const sizes = Array.from({ length: groups }, (_, index) => small + (index < large ? 1 : 0));
    const advancing = Math.min(
      entrants,
      groups * (stage.advancePerGroup || 1) + (stage.advanceBest || 0)
    );
    const shape = { stage, teams: entrants, sizes, advancing };
    entrants = advancing;
    return shape;
  });
}

/**
 * Matches of a KO stage with its placement games: the main bracket, the blocks of its losers and, after a group
 * stage without "best thirds", one block per rank of the teams that are out (3. der Gruppen, 4. …), each game
 * down to place `until` (Infinity lists every possible game).
 */
function knockoutGames(
  entrants: number,
  previous: StageShape | null,
  until: number
): KnockoutGames {
  const result: KnockoutGames = { matches: 0, options: [] };
  placementBlock(entrants, 1, Math.max(2, until), '', result);
  if (previous?.stage.type === 'groups' && !previous.stage.advanceBest) {
    let base = entrants + 1;
    const largest = Math.max(0, ...previous.sizes);
    for (let rank = (previous.stage.advancePerGroup || 1) + 1; rank <= largest; rank++) {
      const count = previous.sizes.filter((size) => size >= rank).length;
      placementBlock(count, base, Math.max(2, until), `${rank}. der Gruppen`, result);
      base += count;
    }
  }
  result.options.sort((a, b) => a.place - b.place);
  return result;
}

/** The placement games the KO stage at `index` can play with `teams` teams. */
export function placementOptions(
  stages: StageDraft[],
  index: number,
  teams: number
): PlacementOption[] {
  const shapes = stageShapes(stages, teams);
  const entrants = shapes[index]?.teams ?? 0;
  return entrants < 2 ? [] : knockoutGames(entrants, shapes[index - 1] ?? null, Infinity).options;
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

const PLACE_NAMES: Record<number, string> = {
  2: 'Zweiter',
  3: 'Dritter',
  4: 'Vierter',
  5: 'Fünfter',
};

interface Place {
  group: string | null;
  rank: number;
  label: string;
}

/**
 * The groups of the second group stage at `index` (as Strapi's `crossGroups` builds them): the qualified teams
 * of the stage before, in seeding order, dealt snake-wise and swapped so teams of one group are kept apart.
 */
export function crossOver(
  stages: StageDraft[],
  index: number,
  teams: number
): { name: string; places: string[] }[] {
  const shapes = stageShapes(stages, teams);
  const previous = shapes[index - 1];
  const current = shapes[index];
  if (!previous || previous.stage.type !== 'groups' || current?.stage.type !== 'groups') return [];
  const firstGroups =
    previous.sizes.length === 1 ? ['Tabelle'] : previous.sizes.map((_, i) => groupName(i));
  const entrants: Place[] = [];
  for (let rank = 1; rank <= (previous.stage.advancePerGroup || 1); rank++) {
    for (const group of firstGroups) entrants.push({ group, rank, label: `${rank}. ${group}` });
  }
  const bestRank = (previous.stage.advancePerGroup || 1) + 1;
  for (let i = 1; i <= (previous.stage.advanceBest || 0); i++) {
    const place = PLACE_NAMES[bestRank] ?? `${bestRank}.-Platzierter`;
    entrants.push({
      group: null,
      rank: bestRank,
      label: i === 1 ? `Bester ${place}` : `${i}. bester ${place}`,
    });
  }
  if (entrants.length < 2) return [];

  const count = Math.max(
    1,
    Math.min(current.stage.groupCount || 1, Math.floor(entrants.length / 2))
  );
  const groups: Place[][] = Array.from({ length: count }, () => []);
  entrants.forEach((entrant, i) => {
    const position = i % count;
    groups[Math.floor(i / count) % 2 ? count - 1 - position : position].push(entrant);
  });
  const same = (a: Place, b: Place) => !!a.group && a.group === b.group;
  const clashes = (group: Place[]) =>
    group.reduce((total, a, i) => total + group.slice(i + 1).filter((b) => same(a, b)).length, 0);
  for (let improved = true; improved;) {
    improved = false;
    for (const group of groups) {
      const clashing = group.findIndex((entry, i) =>
        group.slice(0, i).some((other) => same(entry, other))
      );
      if (clashing < 0) continue;
      const entry = group[clashing];
      const candidates = groups
        .filter((other) => other !== group)
        .flatMap((other) => other.map((candidate, at) => ({ other, at, candidate })))
        .sort(
          (a, b) =>
            Number(b.candidate.rank === entry.rank) - Number(a.candidate.rank === entry.rank)
        );
      for (const { other, at, candidate } of candidates) {
        const before = clashes(group) + clashes(other);
        group[clashing] = candidate;
        other[at] = entry;
        if (clashes(group) + clashes(other) < before) {
          improved = true;
          break;
        }
        group[clashing] = entry;
        other[at] = candidate;
      }
    }
  }
  const offset = previous.sizes.length;
  return groups.map((places, i) => ({
    name: count === 1 ? current.stage.name || 'Finalrunde' : groupName(offset + i),
    places: places.map((place) => place.label),
  }));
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
  let knockoutTeams: number | null = null;
  let knockoutStart: string | null = null;
  const shapes = stageShapes(stages, teams);
  const groupSizeTexts = shapes.map((shape) => {
    if (!shape.sizes.length) return null;
    const small = Math.min(...shape.sizes);
    const large = Math.max(...shape.sizes);
    return small === large ? String(small) : `${small}–${large}`;
  });

  for (const [index, shape] of shapes.entries()) {
    if (shape.stage.type === 'groups') {
      for (const size of shape.sizes)
        matches += roundRobinMatches(size, shape.stage.doubleRoundRobin);
    } else {
      if (shape.teams < 2) continue;
      matches += knockoutGames(
        shape.teams,
        shapes[index - 1] ?? null,
        shape.stage.placeUntil ?? 0
      ).matches;
      knockoutTeams = shape.teams;
      knockoutStart = firstKoRound(shape.teams);
    }
  }

  const fields = Math.max(1, options.fields);
  const slots = Math.ceil(matches / fields);
  const minutes = slots * options.matchMinutes + Math.max(0, slots - 1) * options.breakMinutes;
  const groupSize = groupSizeTexts.find((text) => text !== null) ?? null;
  return { matches, groupSize, groupSizes: groupSizeTexts, knockoutTeams, knockoutStart, minutes };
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
