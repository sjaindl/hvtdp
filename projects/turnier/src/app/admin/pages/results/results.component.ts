import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { StandingsComponent } from '../../../tournament/pages/standings/standings.component';
import { StatsComponent } from '../../../tournament/pages/stats/stats.component';
import { TournamentLiveService } from '../../../tournament/tournament-live.service';
import { publicUrl } from '../../admin-host';
import { AdminTournamentService } from '../../admin-tournament.service';
import { AdminPageHeaderComponent } from '../../ui/page-header/admin-page-header.component';

/**
 * "Tabelle & Stats": the public tables, KO bracket and statistics of the open tournament, shown with the public
 * components (they read the live snapshot, which exists once the tournament is not a draft).
 */
@Component({
  selector: 'app-results',
  templateUrl: './results.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AdminPageHeaderComponent, EmptyStateComponent, StandingsComponent, StatsComponent],
})
export class ResultsComponent {
  readonly store = inject(AdminTournamentService);
  readonly live = inject(TournamentLiveService);
  private location = inject(DOCUMENT).location;

  readonly tab = signal<'tabelle' | 'statistiken'>('tabelle');

  constructor() {
    effect(() => {
      const tournament = this.store.tournament();
      untracked(() => {
        if (tournament && tournament.status !== 'draft') this.live.open(tournament.slug);
        else this.live.close();
      });
    });
    inject(DestroyRef).onDestroy(() => this.live.close());
  }

  publicLink() {
    const slug = this.store.tournament()?.slug;
    return slug ? publicUrl(this.location, `/${slug}/${this.tab()}`) : null;
  }
}
