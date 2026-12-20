import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { Match } from '../../../tournament/tournament.model';
import { byMatchOrder, formatTime, withoutPlay } from '../../../tournament/tournament-view';
import { AdminApiService } from '../../admin-api.service';
import { AdminTournamentService } from '../../admin-tournament.service';
import { MatchEditSheetComponent } from '../../ui/match-edit/match-edit-sheet.component';
import { AdminPageHeaderComponent } from '../../ui/page-header/admin-page-header.component';

/**
 * "Spielplan" (design: "Turnierplaner Admin / Spielplan"): all matches in time order with their state. Scheduled
 * matches start from here (clock on, then the live entry), live ones open the live entry, any match can be
 * edited (time, field, result). "Neu erzeugen" plans all times again before the first match.
 */
@Component({
  selector: 'app-admin-schedule',
  templateUrl: './admin-schedule.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AdminPageHeaderComponent, EmptyStateComponent, MatchEditSheetComponent],
})
export class AdminScheduleComponent {
  readonly store = inject(AdminTournamentService);
  private api = inject(AdminApiService);
  private router = inject(Router);

  readonly formatTime = formatTime;
  /** Stage filter, null for all. */
  readonly stageFilter = signal<string | null>(null);
  readonly editing = signal<string | null>(null);

  readonly stages = computed(() => this.store.snapshot()?.stages ?? []);
  readonly matches = computed(() => {
    const filter = this.stageFilter();
    return [...(this.store.snapshot()?.matches ?? [])]
      .filter((match) => !filter || match.stage === filter)
      .sort(byMatchOrder);
  });
  readonly editMatch = computed(
    () => this.store.snapshot()?.matches.find((match) => match.id === this.editing()) ?? null
  );

  /** With a single field the "Feld" column is left out. */
  readonly multipleFields = computed(() => (this.store.tournament()?.fields.length ?? 0) > 1);

  round(match: Match) {
    const view = this.store.view();
    if (!view) return '';
    return match.group ? view.matchContext(match).split(' · ')[0] : (match.roundName ?? '');
  }

  score(match: Match) {
    if (withoutPlay(match)) return match.walkover ? 'kampflos' : 'entfällt';
    if (match.homeScore === null || match.awayScore === null) return '–';
    const penalties =
      match.homePenalties !== null && match.awayPenalties !== null
        ? ` (${match.homePenalties}:${match.awayPenalties})`
        : '';
    return `${match.homeScore}:${match.awayScore}${penalties}`;
  }

  ready(match: Match) {
    return !!match.home.team && !!match.away.team;
  }

  /** Why a match can't be started yet. */
  notReady(match: Match) {
    return withoutPlay(match)
      ? 'Freilos: das Spiel entfällt.'
      : 'Die Teams stehen noch nicht fest.';
  }

  async start(match: Match) {
    const done = await this.store.run(() => this.api.clock(match.id, 'start'));
    if (done) void this.router.navigate(['/admin', this.store.id(), 'live', match.id]);
  }

  async reschedule() {
    if (!confirm('Alle Anstoßzeiten und Felder neu planen? Händische Änderungen gehen verloren.'))
      return;
    await this.store.run(() => this.api.reschedule(this.store.id()!), 'Spielplan neu geplant.');
  }
}
