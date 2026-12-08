import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { SlidingIndicatorDirective } from '@hvtdp/ui/sliding-indicator/sliding-indicator.directive';
import { MatchCardComponent } from '../../../ui/match-card/match-card.component';
import { TournamentLiveService } from '../../tournament-live.service';
import { formatTime, slots } from '../../tournament-view';

const SLOT_STATE: Record<string, string> = { finished: 'beendet', live: 'läuft', scheduled: '' };

/**
 * Spielplan (design: "Turnierplaner / Spielplan"): the matches by start time, one column per field from lg on,
 * filterable by stage and field; "Zum aktuellen Spiel" scrolls to the running (or next) slot.
 */
@Component({
  selector: 'app-schedule',
  templateUrl: './schedule.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatchCardComponent, EmptyStateComponent, SlidingIndicatorDirective],
})
export class ScheduleComponent {
  private live = inject(TournamentLiveService);
  private document = inject(DOCUMENT);

  readonly slotState = SLOT_STATE;
  readonly view = computed(() => this.live.view()!);
  readonly stages = computed(() =>
    this.view().snapshot.stages.filter((stage) =>
      this.view().matches.some((match) => match.stage === stage.id)
    )
  );

  private readonly playedStage = computed(
    () => this.view().current?.stage ?? this.stages()[0]?.id ?? null
  );
  /** Starts at the stage that is being played (and follows it when the next stage begins). */
  readonly stage = linkedSignal(() => this.playedStage());
  readonly field = signal<string | null>(null);

  private readonly stageMatches = computed(() =>
    this.view().matches.filter((match) => match.stage === this.stage())
  );

  /** Fields in the order of the tournament settings, plus any other field a match uses. */
  readonly fields = computed(() => {
    const used = new Set(this.stageMatches().map((match) => match.field ?? ''));
    const ordered = this.view().tournament.fields.filter((field) => used.has(field));
    return [...ordered, ...[...used].filter((field) => !ordered.includes(field))];
  });

  readonly columns = computed(() => (this.field() !== null ? [this.field()!] : this.fields()));

  readonly slots = computed(() => {
    const field = this.field();
    const matches = this.stageMatches().filter(
      (match) => field === null || (match.field ?? '') === field
    );
    return slots(matches).map((slot, index) => ({
      ...slot,
      id: `slot-${index}`,
      label: formatTime(slot.time),
      cells: this.columns().map(
        (column) => slot.matches.find((match) => (match.field ?? '') === column) ?? null
      ),
    }));
  });

  /** The slot "Zum aktuellen Spiel" jumps to: the running one, else the next one. */
  readonly currentSlot = computed(
    () =>
      this.slots().find((slot) => slot.state === 'live') ??
      this.slots().find((slot) => slot.state === 'scheduled') ??
      null
  );

  readonly gridColumns = computed(() => `72px repeat(${this.columns().length}, minmax(0, 1fr))`);

  selectStage(id: string) {
    this.stage.set(id);
    this.field.set(null);
  }

  jumpToCurrent() {
    const slot = this.currentSlot();
    if (!slot) return;
    const reduced = this.document.defaultView?.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    this.document
      .getElementById(slot.id)
      ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
  }
}
