import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { formatMoney } from '../../tournament-view';
import { TournamentLiveService } from '../../tournament-live.service';

/**
 * Kantinenwertung: which team spent the most at the canteen, live. What it shows is set per tournament — the
 * ranking with amounts, the ranking only, or bars with each team's share of the leader (the server only sends
 * what may be shown).
 */
@Component({
  selector: 'app-canteen-table',
  templateUrl: './canteen.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyStateComponent],
})
export class CanteenComponent {
  private live = inject(TournamentLiveService);

  readonly view = computed(() => this.live.view()!);
  readonly canteen = computed(() => this.view().snapshot.canteen);
  /** Nothing booked yet: all teams tie at zero (in every display mode they then share rank 1). */
  readonly empty = computed(() =>
    (this.canteen()?.rows ?? []).every((row) => row.rank === 1 && !row.total && !row.share)
  );

  teamName(id: string) {
    return this.view().teamName(id);
  }

  money(amount: number | undefined) {
    return formatMoney(amount ?? 0, this.view().tournament.canteenCurrency);
  }

  /** Bar width in percent; a team without bookings keeps a sliver so its row isn't empty. */
  width(share: number | undefined) {
    return Math.max(2, Math.round((share ?? 0) * 100));
  }
}
