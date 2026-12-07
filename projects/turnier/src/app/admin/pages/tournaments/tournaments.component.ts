import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { SPORTS, STATUS_LABELS } from '../../../tournament/tournament-view';
import { AdminApiService } from '../../admin-api.service';
import { publicUrl } from '../../admin-host';
import { TournamentOverview } from '../../admin.model';
import { AdminTournamentService } from '../../admin-tournament.service';
import { AdminPageHeaderComponent } from '../../ui/page-header/admin-page-header.component';

/** "Turniere" (design: "Turnierplaner Admin / Turniere"): all tournaments with status and progress. */
@Component({
  selector: 'app-tournaments',
  templateUrl: './tournaments.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AdminPageHeaderComponent, EmptyStateComponent],
})
export class TournamentsComponent {
  readonly store = inject(AdminTournamentService);
  private api = inject(AdminApiService);
  private location = inject(DOCUMENT).location;

  readonly sports = SPORTS;
  readonly statusLabels = STATUS_LABELS;
  /** documentId of the tournament whose "more" menu is open. */
  readonly menu = signal<string | null>(null);

  constructor() {
    void this.store.loadOverview();
  }

  date(date: string | null) {
    if (!date) return null;
    const [year, month, day] = date.split('-');
    return `${day}.${month}.${year}`;
  }

  progress(entry: TournamentOverview) {
    if (!entry.matches)
      return entry.status === 'registration' ? 'Anmeldung offen' : 'Noch kein Spielplan';
    return `${entry.finished} von ${entry.matches} Spielen`;
  }

  publicLink(entry: TournamentOverview) {
    return publicUrl(this.location, `/${entry.slug}`);
  }

  async remove(entry: TournamentOverview) {
    this.menu.set(null);
    const confirmed = confirm(
      `„${entry.name}“ mit allen Teams, Spielen und Ergebnissen löschen? Das lässt sich nicht rückgängig machen.`
    );
    if (!confirmed) return;
    await this.store.run(() => this.api.deleteTournament(entry.documentId), 'Turnier gelöscht.');
    this.store.forget(entry.documentId);
    await this.store.loadOverview();
  }
}
