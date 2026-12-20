import { Match } from '../../tournament/tournament.model';

export interface BracketRound {
  name: string;
  matches: Match[];
}

/** Placement block of a match (older plans have no `place`: their third-place match has slot 0). */
export const placeOf = (match: Match) => match.place ?? (match.slot === 0 ? 3 : null);

/** The KO matches of a stage in bracket order (round, then slot). */
export const stageMatches = (matches: Match[], stage: string) =>
  matches
    .filter((match) => match.stage === stage)
    .sort((a, b) => (a.round ?? 0) - (b.round ?? 0) || (a.slot ?? 0) - (b.slot ?? 0));

/** The rounds of the main bracket (Viertelfinale … Finale). */
export function mainRounds(matches: Match[]): BracketRound[] {
  const rounds: BracketRound[] = [];
  for (const match of matches) {
    if (placeOf(match) !== null) continue;
    const name = match.roundName ?? `Runde ${match.round}`;
    const last = rounds[rounds.length - 1];
    if (last?.name === name) last.matches.push(match);
    else rounds.push({ name, matches: [match] });
  }
  return rounds;
}

/** The placement games beyond place 3 ("Platzierung 5–8", "Spiel um Platz 5" …), the better places first. */
export function placementBlocks(matches: Match[]): BracketRound[] {
  const blocks: BracketRound[] = [];
  const games = matches
    .filter((match) => (placeOf(match) ?? 0) > 3)
    .sort((a, b) => placeOf(a)! - placeOf(b)! || (a.round ?? 0) - (b.round ?? 0));
  for (const match of games) {
    const name = match.roundName ?? match.label ?? '';
    const block = blocks.find((entry) => entry.name === name);
    if (block) block.matches.push(match);
    else blocks.push({ name, matches: [match] });
  }
  return blocks;
}
