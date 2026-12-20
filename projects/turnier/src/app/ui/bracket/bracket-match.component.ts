import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { Match } from '../../tournament/tournament.model';
import { TournamentLiveService } from '../../tournament/tournament-live.service';
import { formatTime, penaltyText, winner, withoutPlay } from '../../tournament/tournament-view';

/** A match in the KO bracket (design: "TP/BracketMatch"): the winner highlighted, time and field below. */
@Component({
  selector: 'app-bracket-match',
  templateUrl: './bracket-match.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class BracketMatchComponent {
  readonly live = inject(TournamentLiveService);
  readonly match = input.required<Match>();
  readonly sides = ['home', 'away'] as const;

  readonly winner = computed(() => winner(this.match()));

  /** "beendet", "n. 6m 4:3", "LIVE · 7'", "kampflos weiter", "13:50 · Feld 1" (the field only with several). */
  readonly meta = computed(() => {
    const match = this.match();
    const view = this.live.view();
    if (withoutPlay(match)) return match.walkover ? 'kampflos weiter' : 'entfällt';
    if (match.status === 'finished')
      return penaltyText(match, view?.tournament.sport ?? 'other') ?? 'beendet';
    if (match.status === 'live') return view?.liveLabel(match, this.live.now()) ?? 'LIVE';
    return [formatTime(match.scheduledAt), view?.fieldLabel(match)].filter(Boolean).join(' · ');
  });
}
