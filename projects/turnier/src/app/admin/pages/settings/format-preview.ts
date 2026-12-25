import { PlacementMode } from '../../../tournament/tournament.model';
import {
  bracketSize,
  firstKoRound,
  groupName,
  roundName,
} from '../../../tournament/tournament-view';

export interface StageDraft {
  /** documentId; missing for a stage that is not saved yet. */
  id?: string;
  name: string;
  type: 'groups' | 'knockout';
  groupCount: number;
  doubleRoundRobin: boolean;
  advancePerGroup: number;
  advanceBest: number;
  /** Placement games of a KO stage (3 = Spiel um Platz 3, 5 and 7 = the quarter-final losers …). */
  placements: number[];
  /** How the losers of a round reach their games: a placement round of their own, or ranked. */
  placementMode: PlacementMode;
}

export interface PlacementOption {
  place: number;
  /** "Spiel um Platz 5" */
  label: string;
  /** Who plays for it: "Verlierer Viertelfinale", "3. der Gruppen". */
  hint: string;
  /** Teams of its block: with more than two, the mode decides how they get to the game. */
  blockTeams: number;
}

/** Games of one round of a KO stage, e.g. [{ name: 'Halbfinale', count: 2 }, { name: 'Spiel um Platz 5', count: 1 }]. */
export type KnockoutRound = { name: string; count: number }[];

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
  /** The games by round, in play order (the lower places first, as in Strapi). */
  games: { round: number; place: number; name: string }[];
}

/** The selected placement games (null = every possible one) and the mode. */
interface Selection {
  places: Set<number> | null;
  mode: PlacementMode;
}

const selects = (selection: Selection, place: number) =>
  !selection.places || selection.places.has(place);

/** A block of the places [base, last] is needed when a selected game lies in it. */
const wantsBlock = (selection: Selection, base: number, last: number) =>
  !selection.places || [...selection.places].some((place) => place >= base && place < last);

function addGame(result: KnockoutGames, round: number, place: number, name: string) {
  result.matches++;
  result.games.push({ round, place, name });
}

/**
 * One block of places as Strapi's `bracket()` (structure.js) builds it, counting only: the losers of each round
 * play for the places below the winners ("bracket"), or are ranked and play 1. against 2. … ("ranked"); blocks
 * without a selected game are left out.
 */
function placementBlock(
  teams: number,
  base: number,
  depth: number,
  selection: Selection,
  hint: string,
  result: KnockoutGames
) {
  if (teams < 2 || (base > 1 && !wantsBlock(selection, base, base + teams - 1))) return;
  if (base > 1 && selection.mode === 'ranked' && teams > 2) {
    for (let i = 0; i + 1 < teams; i += 2) {
      const place = base + i;
      result.options.push({ place, label: `Spiel um Platz ${place}`, hint, blockTeams: teams });
      if (selects(selection, place)) addGame(result, depth, place, `Spiel um Platz ${place}`);
    }
    return;
  }
  let slots = bracketSize(teams);
  let alive = teams;
  for (let round = 1; slots > 1; round++) {
    const count = slots / 2;
    // Byes: of `count` pairings only `alive - count` are real matches.
    const played = alive - count;
    if (base === 1) {
      for (let i = 0; i < played; i++) addGame(result, depth + round - 1, 1, roundName(count));
    } else if (count === 1) {
      if (played === 1) {
        result.options.push({
          place: base,
          label: `Spiel um Platz ${base}`,
          hint,
          blockTeams: teams,
        });
        if (selects(selection, base))
          addGame(result, depth + round - 1, base, `Spiel um Platz ${base}`);
      }
    } else {
      const name = `Platzierung ${base}–${base + teams - 1}`;
      for (let i = 0; i < played; i++) addGame(result, depth + round - 1, base, name);
    }
    placementBlock(
      played,
      base + count,
      depth + round,
      selection,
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
 * stage without "best thirds", one block per rank of the teams that are out (3. der Gruppen, 4. …).
 */
function knockoutGames(
  entrants: number,
  previous: StageShape | null,
  selection: Selection
): KnockoutGames {
  const result: KnockoutGames = { matches: 0, options: [], games: [] };
  placementBlock(entrants, 1, 1, selection, '', result);
  if (previous?.stage.type === 'groups' && !previous.stage.advanceBest) {
    let base = entrants + 1;
    const largest = Math.max(0, ...previous.sizes);
    for (let rank = (previous.stage.advancePerGroup || 1) + 1; rank <= largest; rank++) {
      const count = previous.sizes.filter((size) => size >= rank).length;
      placementBlock(count, base, 1, selection, `${rank}. der Gruppen`, result);
      base += count;
    }
  }
  result.options.sort((a, b) => a.place - b.place);
  return result;
}

const selectionOf = (stage: StageDraft): Selection => ({
  places: new Set(stage.placements ?? []),
  mode: stage.placementMode ?? 'bracket',
});

/** The KO stage at `index` of the shapes: its teams and the stage before. */
interface KnockoutBase {
  entrants: number;
  previous: StageShape | null;
}

const knockoutBase = (shapes: StageShape[], index: number): KnockoutBase => ({
  entrants: shapes[index]?.teams ?? 0,
  previous: shapes[index - 1] ?? null,
});

const gamesOf = (base: KnockoutBase, selection: Selection): KnockoutGames =>
  base.entrants < 2
    ? { matches: 0, options: [], games: [] }
    : knockoutGames(base.entrants, base.previous, selection);

/** Every placement game the stage can play (the same places in both modes). */
const optionsOf = (base: KnockoutBase) => gamesOf(base, { places: null, mode: 'bracket' }).options;

/** The selected games in both modes: the mode matters when they differ (e.g. Platz 5 or 7 from the quarter-finals). */
function modesOf(base: KnockoutBase, stage: StageDraft) {
  const selection = selectionOf(stage);
  const bracket = gamesOf(base, { ...selection, mode: 'bracket' });
  const ranked = gamesOf(base, { ...selection, mode: 'ranked' });
  return {
    bracket,
    ranked,
    matters: JSON.stringify(bracket.games) !== JSON.stringify(ranked.games),
  };
}

/** The games by round in play order, plus the number of matches (for the overview in the format step). */
function roundsOf(result: KnockoutGames): { rounds: KnockoutRound[]; matches: number } {
  const rounds: KnockoutRound[] = [];
  const games = [...result.games].sort((a, b) => a.round - b.round || b.place - a.place);
  for (const game of games) {
    const round = (rounds[game.round - 1] ??= []);
    const entry = round.find((other) => other.name === game.name);
    if (entry) entry.count++;
    else round.push({ name: game.name, count: 1 });
  }
  return { rounds: rounds.filter(Boolean), matches: result.matches };
}

/** The selected places the stage can play, sorted (a place left over from another start round or team count drops out). */
const playableOf = (stage: StageDraft, options: PlacementOption[]) => {
  const possible = new Set(options.map((option) => option.place));
  return (stage.placements ?? []).filter((place) => possible.has(place)).sort((a, b) => a - b);
};

/** The placement games the KO stage at `index` can play with `teams` teams (the same in both modes). */
export function placementOptions(
  stages: StageDraft[],
  index: number,
  teams: number
): PlacementOption[] {
  return optionsOf(knockoutBase(stageShapes(stages, teams), index));
}

/**
 * The selected placement games of the KO stage at `index` that it can play: what is saved, since Strapi refuses
 * places that get no game of their own.
 */
export function playablePlacements(stages: StageDraft[], index: number, teams: number): number[] {
  return playableOf(stages[index], placementOptions(stages, index, teams));
}

/** Whether the mode matters: the selected games differ between the modes. */
export function modeMatters(stages: StageDraft[], index: number, teams: number) {
  return modesOf(knockoutBase(stageShapes(stages, teams), index), stages[index]).matters;
}

/** Teams in the KO stage at `index`. */
export function knockoutTeams(stages: StageDraft[], index: number, teams: number) {
  return stageShapes(stages, teams)[index]?.teams ?? 0;
}

/** Groups the group stage at `index` really gets (at least two teams each, so maybe fewer than set). */
export function realGroupCount(stages: StageDraft[], index: number, teams: number) {
  return stageShapes(stages, teams)[index]?.sizes.length ?? 0;
}

/**
 * The rounds of the KO stage at `index` with its selected placement games, in play order, plus the number of
 * matches (for the overview in the format step).
 */
export function knockoutRounds(
  stages: StageDraft[],
  index: number,
  teams: number,
  stage: StageDraft = stages[index]
): { rounds: KnockoutRound[]; matches: number } {
  return roundsOf(gamesOf(knockoutBase(stageShapes(stages, teams), index), selectionOf(stage)));
}

export interface StartRound {
  /** Teams in the KO stage. */
  teams: number;
  /** "Viertelfinale" */
  name: string;
  advancePerGroup: number;
  advanceBest: number;
  /** "je Gruppe 2 + 2 beste Dritte" */
  rule: string;
}

/** "je Gruppe 2 + 2 beste Dritte", "je Gruppe der Erste" */
function advanceRule(perGroup: number, best: number) {
  const base = perGroup === 1 ? 'je Gruppe der Erste' : `je Gruppe ${perGroup}`;
  if (!best) return base;
  const place = PLACE_NAMES[perGroup + 1] ?? `${perGroup + 1}.-Platzierter`;
  const plural = place.endsWith('er') ? `${place.slice(0, -2)}e` : place;
  return `${base} + ${best === 1 ? `der beste ${plural}` : `${best} beste ${plural}`}`;
}

/**
 * Start rounds a KO stage after a group stage can have (Finale … Sechzehntelfinale), each with how many teams of
 * every group go through and how many of the next rank fill it up. Empty for a KO-only tournament: there the
 * teams decide the first round.
 */
export function startRoundChoices(
  stages: StageDraft[],
  index: number,
  teams: number
): StartRound[] {
  const previous = stageShapes(stages, teams)[index - 1];
  if (!previous || previous.stage.type !== 'groups') return [];
  const groups = previous.sizes.length;
  const smallest = Math.min(...previous.sizes);
  const choices: StartRound[] = [];
  for (const size of [2, 4, 8, 16, 32]) {
    const perGroup = Math.floor(size / groups);
    const best = size - perGroup * groups;
    const nextRank = previous.sizes.filter((groupSize) => groupSize > perGroup).length;
    if (perGroup < 1 || perGroup > 4 || perGroup > smallest || best > 8 || best > nextRank)
      continue;
    choices.push({
      teams: size,
      name: roundName(size / 2),
      advancePerGroup: perGroup,
      advanceBest: best,
      rule: advanceRule(perGroup, best),
    });
  }
  return choices;
}

/** "je Gruppe 2 + 2 beste Dritte" for the group stage before the KO stage at `index`. */
export function currentAdvanceRule(stages: StageDraft[], index: number) {
  const previous = stages[index - 1];
  if (previous?.type !== 'groups') return null;
  return advanceRule(previous.advancePerGroup || 1, previous.advanceBest || 0);
}

export interface KnockoutTemplate {
  id: string;
  title: string;
  /** Teams in the KO stage (its first round). */
  teams: number;
  placements: number[];
  placementMode: PlacementMode;
  /** What the mode means for this template, if it matters. */
  hint: string | null;
}

/** Ready-made KO systems for the format step. */
export const KO_TEMPLATES: KnockoutTemplate[] = [
  {
    id: 'sf-3',
    title: 'Sechzehntelfinale',
    teams: 32,
    placements: [3],
    placementMode: 'bracket',
    hint: null,
  },
  {
    id: 'af-3',
    title: 'Achtelfinale',
    teams: 16,
    placements: [3],
    placementMode: 'bracket',
    hint: null,
  },
  {
    id: 'vf-3',
    title: 'Viertelfinale',
    teams: 8,
    placements: [3],
    placementMode: 'bracket',
    hint: null,
  },
  {
    id: 'vf-357-ranked',
    title: 'Viertelfinale · alle Plätze',
    teams: 8,
    placements: [3, 5, 7],
    placementMode: 'ranked',
    hint: 'Platz 5 und 7 direkt, Verlierer gereiht',
  },
  {
    id: 'vf-357-bracket',
    title: 'Viertelfinale · alle Plätze',
    teams: 8,
    placements: [3, 5, 7],
    placementMode: 'bracket',
    hint: 'mit Platzierungsrunde 5–8',
  },
  {
    id: 'hf-3',
    title: 'Halbfinale',
    teams: 4,
    placements: [3],
    placementMode: 'bracket',
    hint: null,
  },
];

/**
 * The KO stage at `index` with a template applied, without changing anything (for its preview): the start round
 * via the group stage before, and the template's placement games the stage can play, with its mode.
 */
export function withTemplate(
  stages: StageDraft[],
  index: number,
  teams: number,
  template: KnockoutTemplate,
  starts: StartRound[] = startRoundChoices(stages, index, teams)
): StageDraft[] | null {
  const copy = stages.map((stage) => ({ ...stage, placements: [...(stage.placements ?? [])] }));
  const previous = copy[index - 1];
  if (previous?.type === 'groups') {
    const start = starts.find((choice) => choice.teams === template.teams);
    if (!start) return null;
    previous.advancePerGroup = start.advancePerGroup;
    previous.advanceBest = start.advanceBest;
  } else if (bracketSize(Math.max(2, teams)) !== template.teams) {
    // KO only: the teams decide the first round.
    return null;
  }
  copy[index] = {
    ...copy[index],
    placements: [...template.placements],
    placementMode: template.placementMode,
  };
  copy[index].placements = playablePlacements(copy, index, teams);
  return copy;
}

/** Whether `applied` (a template applied with `withTemplate`) is what the stages have now. */
function matchesTemplate(
  stages: StageDraft[],
  applied: StageDraft[],
  index: number,
  playable: number[],
  matters: boolean
) {
  const [previous, stage] = [stages[index - 1], stages[index]];
  const [appliedPrevious, appliedStage] = [applied[index - 1], applied[index]];
  return (
    (!previous ||
      ((previous.advancePerGroup || 1) === (appliedPrevious.advancePerGroup || 1) &&
        (previous.advanceBest || 0) === (appliedPrevious.advanceBest || 0))) &&
    appliedStage.placements.join() === playable.join() &&
    (!matters || appliedStage.placementMode === stage.placementMode)
  );
}

export interface KnockoutSetup {
  /** Teams in the KO stage. */
  teams: number;
  /** Start rounds after a group stage. */
  starts: StartRound[];
  options: PlacementOption[];
  modeMatters: boolean;
  /** KO matches with the selected games in each mode. */
  modeMatches: Record<PlacementMode, number>;
  rounds: { rounds: KnockoutRound[]; matches: number };
  /** The templates that fit, with their rounds. */
  templates: { template: KnockoutTemplate; rounds: KnockoutRound[]; matches: number }[];
  /** The template the stage matches, if any (the mode only counts where it matters). */
  active: KnockoutTemplate | null;
}

/** Everything the format step shows for the KO stage at `index`, computed once. */
export function knockoutSetup(stages: StageDraft[], index: number, teams: number): KnockoutSetup {
  const stage = stages[index];
  const base = knockoutBase(stageShapes(stages, teams), index);
  const starts = startRoundChoices(stages, index, teams);
  const options = optionsOf(base);
  const playable = playableOf(stage, options);
  const modes = modesOf(base, stage);
  const current = stage.placementMode === 'ranked' ? modes.ranked : modes.bracket;
  let active: KnockoutTemplate | null = null;
  const templates = KO_TEMPLATES.flatMap((template) => {
    const applied = withTemplate(stages, index, teams, template, starts);
    if (!applied) return [];
    if (!active && matchesTemplate(stages, applied, index, playable, modes.matters))
      active = template;
    return [{ template, ...knockoutRounds(applied, index, teams) }];
  });
  return {
    teams: base.entrants,
    starts,
    options,
    modeMatters: modes.matters,
    modeMatches: { bracket: modes.bracket.matches, ranked: modes.ranked.matches },
    rounds: roundsOf(current),
    templates,
    active,
  };
}

/** The template the KO stage at `index` matches, if any (the mode only counts where it matters). */
export function activeTemplate(stages: StageDraft[], index: number, teams: number) {
  return knockoutSetup(stages, index, teams).active;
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

/** "Geplante Teams" as Strapi takes it: a whole number from 2 to 256, otherwise none. */
export const plannedTeams = (value: number | null | undefined): number | null =>
  Number.isInteger(value) && value! >= 2 && value! <= 256 ? value! : null;

/**
 * Team count for the options and the saved placement games: the planned teams ("Geplante Teams"), or without a plan
 * the entered ones (`assumedTeams` while there are none); more entered teams than planned win.
 */
export function optionTeams(
  stages: StageDraft[],
  entered: number,
  planned: number | null = null
): number {
  return Math.max(entered, planned ?? (entered >= 2 ? entered : assumedTeams(stages)));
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
        selectionOf(shape.stage)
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
