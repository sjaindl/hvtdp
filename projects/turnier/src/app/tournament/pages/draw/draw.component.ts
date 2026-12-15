import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { TournamentLiveService } from '../../tournament-live.service';
import { groupName } from '../../tournament-view';

const REPLAY_STEP_MS = 900;

/**
 * Auslosung (design: "Turnierplaner / Auslosung"): the pots with the teams already drawn ticked off, the latest
 * lot and the groups filling up. A live draw arrives lot by lot through the live updates; "nochmal ansehen"
 * replays a finished draw. Without groups (KO only) the lots are the seeding list.
 */
@Component({
  selector: 'app-draw',
  templateUrl: './draw.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyStateComponent],
})
export class DrawComponent {
  private live = inject(TournamentLiveService);

  /** Number of lots shown while replaying, null otherwise. */
  readonly replay = signal<number | null>(null);
  private timer: ReturnType<typeof setInterval> | null = null;

  readonly view = computed(() => this.live.view()!);
  readonly stage = computed(() => this.view().snapshot.stages.find((stage) => stage.draw) ?? null);
  readonly draw = computed(() => this.stage()?.draw ?? null);
  readonly total = computed(() => this.draw()?.total ?? 0);
  readonly groupCount = computed(() =>
    this.stage()?.type === 'groups' ? (this.stage()?.groupCount ?? 0) : 0
  );

  readonly lots = computed(() => {
    const sequence = this.draw()?.sequence ?? [];
    return sequence.slice(0, this.replay() ?? sequence.length);
  });
  readonly drawn = computed(() => new Set(this.lots().map((lot) => lot.team)));
  readonly done = computed(() => this.lots().length >= this.total());

  readonly latest = computed(() => {
    const lots = this.lots();
    const lot = lots[lots.length - 1];
    if (!lot) return null;
    const team = this.view().team(lot.team);
    return {
      index: lots.length,
      team: team?.name ?? '',
      pot: this.potsUsed() ? (team?.pot ?? null) : null,
      target: lot.group !== null ? `in ${groupName(lot.group)}` : `Setzplatz ${lots.length}`,
    };
  });

  readonly potsUsed = computed(
    () =>
      Boolean(this.view().tournament.usePots) &&
      this.view().snapshot.teams.some((team) => team.pot !== null)
  );

  readonly pots = computed(() => {
    const teams = [...this.view().snapshot.teams].sort((a, b) =>
      a.name.localeCompare(b.name, 'de')
    );
    if (!this.potsUsed()) return [{ title: 'Teams', teams }];
    const numbers = [...new Set(teams.map((team) => team.pot))].sort(
      (a, b) => (a ?? Infinity) - (b ?? Infinity)
    );
    return numbers.map((pot) => ({
      title: pot === null ? 'Ohne Topf' : `Topf ${pot}`,
      teams: teams.filter((team) => team.pot === pot),
    }));
  });

  readonly groups = computed(() => {
    const count = this.groupCount();
    const size = count ? Math.ceil(this.total() / count) : 0;
    const latest = this.lots()[this.lots().length - 1];
    return Array.from({ length: count }, (_, index) => {
      const teams = this.lots()
        .filter((lot) => lot.group === index)
        .map((lot) => ({
          id: lot.team,
          name: this.view().teamName(lot.team),
          isNew: lot === latest && !this.done(),
        }));
      const open = this.done() ? 0 : Math.max(0, size - teams.length);
      return {
        name: groupName(index),
        teams,
        size,
        open: Array.from({ length: open }, (_, slot) => slot),
      };
    });
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopReplay());
  }

  startReplay() {
    this.stopReplay();
    this.replay.set(0);
    this.timer = setInterval(() => {
      const next = (this.replay() ?? 0) + 1;
      if (next >= (this.draw()?.sequence.length ?? 0)) this.stopReplay();
      else this.replay.set(next);
    }, REPLAY_STEP_MS);
  }

  private stopReplay() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.replay.set(null);
  }
}
