import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { SlidingIndicatorDirective } from '@hvtdp/ui/sliding-indicator/sliding-indicator.directive';
import { BracketComponent } from '../../../ui/bracket/bracket.component';
import { GroupTableComponent } from '../../../ui/group-table/group-table.component';
import { TournamentLiveService } from '../../tournament-live.service';
import { firstKoRound, tiebreakerLabel } from '../../tournament-view';

const PLACES: Record<number, string> = {
  1: 'Ersten',
  2: 'Zweiten',
  3: 'Dritten',
  4: 'Vierten',
  5: 'Fünften',
};

/**
 * Tabelle (design: "Turnierplaner / Tabelle"): the group tables with the qualifying places marked, the table of
 * the best teams of the next rank, and the KO bracket. On phones "Gruppen" and "KO-Phase" are switched with chips.
 */
@Component({
  selector: 'app-standings',
  templateUrl: './standings.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GroupTableComponent, BracketComponent, EmptyStateComponent, SlidingIndicatorDirective],
})
export class StandingsComponent {
  private live = inject(TournamentLiveService);

  readonly view = computed(() => this.live.view()!);
  readonly groupStages = computed(() =>
    this.view().snapshot.stages.filter((stage) => stage.type === 'groups' && stage.groups.length)
  );
  readonly knockoutStages = computed(() =>
    this.view().snapshot.stages.filter(
      (stage) =>
        stage.type === 'knockout' && this.view().matches.some((match) => match.stage === stage.id)
    )
  );

  /** Phones start with the KO phase once it has begun. */
  private readonly knockoutStarted = computed(() => {
    const stage = this.view().current?.stage;
    return (
      this.knockoutStages().some((ko) => ko.id === stage) ||
      (this.view().tournament.status === 'finished' && this.knockoutStages().length > 0)
    );
  });
  private readonly defaultPhase = computed<'groups' | 'knockout'>(() =>
    this.knockoutStarted() || !this.groupStages().length ? 'knockout' : 'groups'
  );
  /** The chosen phase survives snapshot reloads; it follows the default only when that changes. */
  readonly phase = linkedSignal<'groups' | 'knockout', 'groups' | 'knockout'>({
    source: this.defaultPhase,
    computation: (phase, previous) =>
      previous && previous.source === phase ? previous.value : phase,
  });

  /** Teams placed up to this rank advance (only when a stage follows). */
  qualify(stageId: string): number {
    const stages = this.view().snapshot.stages;
    const index = stages.findIndex((stage) => stage.id === stageId);
    return index >= 0 && index < stages.length - 1 ? (stages[index].advancePerGroup ?? 0) : 0;
  }

  roundsText(groupId: string): string {
    const { played, total } = this.view().groupRounds(groupId);
    return total ? `nach ${played} von ${total} ${total === 1 ? 'Runde' : 'Runden'}` : '';
  }

  bestTitle(rank: number): string {
    return `Beste ${PLACES[rank] ?? `${rank}.-Platzierte`}`;
  }

  /** "Viertelfinale · Reihung: Punkte, Tordifferenz, Tore, direktes Duell". */
  readonly legend = computed(() => {
    const { tiebreakers, scoring } = this.view().tournament;
    const order = [
      'points' as const,
      ...tiebreakers.filter((tiebreaker) => tiebreaker !== 'points'),
    ]
      .map((tiebreaker) => tiebreakerLabel(tiebreaker, scoring.scoreUnit))
      .join(', ');
    const ko = this.view().snapshot.stages.find((stage) => stage.type === 'knockout');
    const firstRound = ko
      ? (this.view().matches.find((match) => match.stage === ko.id && match.round === 1)
          ?.roundName ?? this.koStart())
      : null;
    return firstRound ? `${firstRound} · Reihung: ${order}` : `Reihung: ${order}`;
  });

  /** First KO round before the bracket exists (from the number of qualified teams). */
  private koStart(): string | null {
    const groups = this.groupStages()[0];
    if (!groups) return null;
    return firstKoRound(
      (groups.groupCount ?? 1) * (groups.advancePerGroup ?? 0) + (groups.advanceBest ?? 0)
    );
  }
}
