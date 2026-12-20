import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { Stage } from '../../tournament/tournament.model';
import { TournamentLiveService } from '../../tournament/tournament-live.service';
import { BracketMatchComponent } from './bracket-match.component';
import { mainRounds, placeOf, placementBlocks, stageMatches } from './bracket-rounds';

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
    stageMatches(this.live.view()?.matches ?? [], this.stage().id)
  );

  readonly thirdPlace = computed(
    () => this.matches().find((match) => placeOf(match) === 3) ?? null
  );

  readonly rounds = computed(() => mainRounds(this.matches()));

  readonly placements = computed(() => placementBlocks(this.matches()));

  readonly champion = computed(() => this.live.view()?.champion ?? null);
}
