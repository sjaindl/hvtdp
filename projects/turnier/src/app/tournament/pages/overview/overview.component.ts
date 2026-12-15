import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { marked } from 'marked';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { MatchCardComponent } from '../../../ui/match-card/match-card.component';
import { QrCardComponent } from '../../../ui/qr-card/qr-card.component';
import { TournamentLiveService } from '../../tournament-live.service';
import { clockTime, formatTime } from '../../tournament-view';

/**
 * Übersicht: live matches, the next ones and the latest results; beside them the QR code (desktop), the Ablauf,
 * the game mode and the description from the CMS.
 */
@Component({
  selector: 'app-overview',
  templateUrl: './overview.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatchCardComponent, QrCardComponent, EmptyStateComponent],
})
export class OverviewComponent {
  readonly live = inject(TournamentLiveService);

  readonly view = computed(() => this.live.view()!);
  readonly upcoming = computed(() => this.view().upcoming());
  readonly recent = computed(() => this.view().recent());
  readonly timeline = computed(() =>
    this.view().timeline.map((item) => ({ ...item, time: clockTime(item.time) }))
  );

  /** Index of the Ablauf entry that is on now: the last one starting before the current match. */
  readonly currentStep = computed(() => {
    const current = this.view().current;
    if (this.view().tournament.status !== 'running' || !current?.scheduledAt) return -1;
    const time = formatTime(current.scheduledAt);
    return this.timeline().reduce(
      (step, item, index) => (item.time && item.time <= time ? index : step),
      -1
    );
  });

  /** The description is Markdown; [innerHTML] keeps Angular's sanitizer in place. */
  readonly description = computed(() => {
    const text = this.view().tournament.description;
    return text ? (marked.parse(text, { async: false, breaks: true, gfm: true }) as string) : '';
  });
}
