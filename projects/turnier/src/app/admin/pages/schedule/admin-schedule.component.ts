import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CdkDrag, CdkDragHandle } from '@angular/cdk/drag-drop';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { Match } from '../../../tournament/tournament.model';
import { byMatchOrder, formatTime, withoutPlay } from '../../../tournament/tournament-view';
import { AdminApiService } from '../../admin-api.service';
import { AdminTournamentService } from '../../admin-tournament.service';
import { MatchEditSheetComponent } from '../../ui/match-edit/match-edit-sheet.component';
import { AdminPageHeaderComponent } from '../../ui/page-header/admin-page-header.component';
import { SwapDrag } from '../../ui/swap-drag';

/**
 * "Spielplan" (design: "Turnierplaner Admin / Spielplan"): all matches in time order with their state. Scheduled
 * matches start from here (clock on, then the live entry), live ones open the live entry, any match can be
 * edited (time, field, result). Two scheduled matches swap their times and fields by dragging one onto the other
 * by its handle — only by drag & drop, so a stray tap swaps nothing (Strapi rejects swaps with a team, field or
 * order conflict). "Neu erzeugen" plans all
 * times again before the first match.
 */
@Component({
  selector: 'app-admin-schedule',
  templateUrl: './admin-schedule.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    CdkDrag,
    CdkDragHandle,
    AdminPageHeaderComponent,
    EmptyStateComponent,
    MatchEditSheetComponent,
  ],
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

  readonly order = new SwapDrag(
    'match',
    () => !this.store.busy(),
    (a, b) => this.store.run(() => this.api.matchSwap(this.store.id()!, a, b), 'Spiele getauscht.'),
    (a, b) => this.swappable(a) && this.swappable(b)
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

  /** Only matches that haven't started change their place in the schedule. */
  swappable(id: string) {
    return this.store.snapshot()?.matches.find((match) => match.id === id)?.status === 'scheduled';
  }

  /** Background of a scheduled row (it moves while dragged): highlighted while dragged or as the drop target. */
  highlight(match: Match) {
    if (match.status !== 'scheduled') return '';
    if (this.order.dropTarget() === match.id)
      return 'bg-pink-50 outline-2 outline-dashed outline-pink-600';
    return this.order.dragging() === match.id
      ? 'relative z-10 bg-navy-50 shadow-lg outline-2 outline-navy-700 dark:outline-navy-100'
      : 'bg-white';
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
