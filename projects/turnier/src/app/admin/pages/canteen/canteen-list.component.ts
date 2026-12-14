import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { formatDay } from '../../../tournament/tournament-view';
import { AdminApiService } from '../../admin-api.service';
import { CanteenTournament } from '../../admin.model';
import { AdminPageHeaderComponent } from '../../ui/page-header/admin-page-header.component';

/** Start page of the Kantine: the tournaments with a Kantinenwertung; a single one opens right away. */
@Component({
  selector: 'app-canteen-list',
  templateUrl: './canteen-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AdminPageHeaderComponent, EmptyStateComponent],
})
export class CanteenListComponent {
  private api = inject(AdminApiService);
  private router = inject(Router);

  readonly tournaments = signal<CanteenTournament[] | null>(null);
  readonly failed = signal(false);
  readonly formatDay = formatDay;

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const tournaments = await this.api.canteenTournaments();
      if (tournaments.length === 1) {
        await this.router.navigate(['/admin/kantine', tournaments[0].documentId], {
          replaceUrl: true,
        });
        return;
      }
      this.tournaments.set(tournaments);
    } catch {
      this.failed.set(true);
    }
  }
}
