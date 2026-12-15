import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith } from 'rxjs';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { PageIntroComponent } from '@hvtdp/ui/page-intro/page-intro.component';
import { TournamentSummary } from '../tournament.model';
import { TournamentListService } from '../tournament-list.service';
import { SPORTS, STATUS_LABELS, formatDay } from '../tournament-view';

type ListState =
  { state: 'loading' } | { state: 'error' } | { state: 'ready'; tournaments: TournamentSummary[] };

/** All public tournaments, newest first (the start page shows it when no tournament is current). */
@Component({
  selector: 'app-tournament-list',
  templateUrl: './tournament-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, PageIntroComponent, EmptyStateComponent],
})
export class TournamentListComponent {
  readonly sports = SPORTS;
  readonly statusLabels = STATUS_LABELS;

  readonly list = toSignal(
    inject(TournamentListService).tournaments$.pipe(
      map((tournaments): ListState => ({ state: 'ready', tournaments })),
      catchError(() => of<ListState>({ state: 'error' })),
      startWith<ListState>({ state: 'loading' })
    ),
    { requireSync: true }
  );

  readonly tournaments = computed(() => {
    const list = this.list();
    return list.state === 'ready'
      ? list.tournaments.map((tournament) => ({
          ...tournament,
          meta: [formatDay(tournament.date), tournament.venue].filter(Boolean).join(' · '),
        }))
      : [];
  });

  reload() {
    location.reload();
  }
}
