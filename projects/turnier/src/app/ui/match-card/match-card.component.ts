import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { Match } from '../../tournament/tournament.model';
import { TournamentLiveService } from '../../tournament/tournament-live.service';
import { formatTime, penaltyText, winner, withoutPlay } from '../../tournament/tournament-view';

/**
 * A match with status, score and goals (design: "TP/MatchCard", scheduled / live / finished). The live match
 * gets the rotating gradient border, a changed score pops.
 */
@Component({
  selector: 'app-match-card',
  templateUrl: './match-card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class MatchCardComponent {
  readonly live = inject(TournamentLiveService);
  readonly match = input.required<Match>();
  readonly sides = ['home', 'away'] as const;

  readonly winner = computed(() => winner(this.match()));
  /** Match without play: KO walkover or a group match against a Freilos place. */
  readonly withoutPlay = computed(() => withoutPlay(this.match()));
  readonly time = computed(() => formatTime(this.match().scheduledAt));
  readonly penalties = computed(() =>
    penaltyText(this.match(), this.live.view()?.tournament.sport ?? 'other')
  );
  readonly eventLine = computed(() => this.live.view()?.eventLine(this.match()) ?? null);
}
