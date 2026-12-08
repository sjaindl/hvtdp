import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { Match, Stage } from '../../tournament/tournament.model';
import { TournamentLiveService } from '../../tournament/tournament-live.service';
import { BracketMatchComponent } from './bracket-match.component';

interface Round {
  name: string;
  matches: Match[];
}

/**
 * KO bracket of a stage: one column per round with the third-place match below the final and the winner at the
 * end (from lg on); on smaller screens the rounds as a list.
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

  readonly thirdPlace = computed(() => this.matches().find((match) => match.slot === 0) ?? null);

  readonly rounds = computed(() => {
    const rounds: Round[] = [];
    for (const match of this.matches()) {
      if (match === this.thirdPlace()) continue;
      const name = match.roundName ?? `Runde ${match.round}`;
      const last = rounds[rounds.length - 1];
      if (last?.name === name) last.matches.push(match);
      else rounds.push({ name, matches: [match] });
    }
    return rounds;
  });

  readonly champion = computed(() => this.live.view()?.champion ?? null);
}
