import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { SlidingIndicatorDirective } from '@hvtdp/ui/sliding-indicator/sliding-indicator.directive';
import { Player } from '../../tournament.model';
import { TournamentLiveService } from '../../tournament-live.service';

const byNumber = (a: Player, b: Player) =>
  (a.number ?? Infinity) - (b.number ?? Infinity) || a.name.localeCompare(b.name, 'de');

/** Teams: one card per team with its group and all registered players, filterable by group. */
@Component({
  selector: 'app-teams',
  templateUrl: './teams.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyStateComponent, SlidingIndicatorDirective],
})
export class TeamsComponent {
  private live = inject(TournamentLiveService);

  readonly group = signal<string | null>(null);

  readonly teams = computed(() => {
    const view = this.live.view()!;
    return view.snapshot.teams.map((team) => ({
      ...team,
      group: view.teamGroup(team.id),
      players: [...team.players].sort(byNumber),
    }));
  });

  readonly groups = computed(() =>
    [
      ...new Set(
        this.teams()
          .map((team) => team.group)
          .filter((group): group is string => Boolean(group))
      ),
    ].sort()
  );

  readonly shown = computed(() => {
    const group = this.group();
    return group ? this.teams().filter((team) => team.group === group) : this.teams();
  });
}
