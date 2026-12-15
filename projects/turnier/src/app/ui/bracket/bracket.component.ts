import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { Match, Stage } from '../../tournament/tournament.model';
import { TournamentLiveService } from '../../tournament/tournament-live.service';
import { BracketMatchComponent } from './bracket-match.component';

interface Round {
  name: string;
  matches: Match[];
}

/** Placement block of a match (older plans have no `place`: their third-place match has slot 0). */
const placeOf = (match: Match) => match.place ?? (match.slot === 0 ? 3 : null);

/**
 * KO bracket of a stage: one column per round with the third-place match below the final and the winner at the
 * end (from lg on); on smaller screens the rounds as a list. The other placement games ("Platzierung 5–8",
 * "Spiel um Platz 5" …) follow below, the better places first.
 */
@Component({
  selector: 'app-bracket',
  templateUrl: './bracket.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BracketMatchComponent],
  host: { class: 'block' },
})
export class BracketComponent {
  private live = inject(TournamentLiveService);
  readonly stage = input.required<Stage>();

  private readonly matches = computed(() =>
    (this.live.view()?.matches ?? [])
      .filter((match) => match.stage === this.stage().id)
      .sort((a, b) => (a.round ?? 0) - (b.round ?? 0) || (a.slot ?? 0) - (b.slot ?? 0))
  );

  readonly thirdPlace = computed(
    () => this.matches().find((match) => placeOf(match) === 3) ?? null
  );

  readonly rounds = computed(() => {
    const rounds: Round[] = [];
    for (const match of this.matches()) {
      if (placeOf(match) !== null) continue;
      const name = match.roundName ?? `Runde ${match.round}`;
      const last = rounds[rounds.length - 1];
      if (last?.name === name) last.matches.push(match);
      else rounds.push({ name, matches: [match] });
    }
    return rounds;
  });

  readonly placements = computed(() => {
    const blocks: Round[] = [];
    const games = this.matches()
      .filter((match) => (placeOf(match) ?? 0) > 3)
      .sort((a, b) => placeOf(a)! - placeOf(b)! || (a.round ?? 0) - (b.round ?? 0));
    for (const match of games) {
      const name = match.roundName ?? match.label ?? '';
      const block = blocks.find((entry) => entry.name === name);
      if (block) block.matches.push(match);
      else blocks.push({ name, matches: [match] });
    }
    return blocks;
  });

  readonly champion = computed(() => this.live.view()?.champion ?? null);
}
