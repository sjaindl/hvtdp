import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { CdkDrag } from '@angular/cdk/drag-drop';

import { Match, Side, Stage } from '../../../../tournament/tournament.model';
import { formatTime } from '../../../../tournament/tournament-view';
import {
  BracketRound,
  mainRounds,
  placeOf,
  placementBlocks,
  stageMatches,
} from '../../../../ui/bracket/bracket-rounds';
import { AdminApiService } from '../../../admin-api.service';
import { KnockoutSlot } from '../../../admin.model';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { SlotSheetComponent } from '../../../ui/slot-sheet/slot-sheet.component';
import { SwapDrag } from '../../../ui/swap-drag';

const slotKey = (slot: KnockoutSlot) => `${slot.match}:${slot.side}`;
const slotOf = (key: string): KnockoutSlot => {
  const [match, side] = key.split(':');
  return { match, side: side as Side };
};

/**
 * KO stage after the draw, for when a team withdraws or goes home: swap two slots of a round (drag one onto the
 * other or tap both), put another team into a slot, give it a Freilos (the opponent goes through without
 * playing) or reset it to its placeholder. Slots of matches that have started are locked.
 */
@Component({
  selector: 'app-knockout-editor',
  templateUrl: './knockout-editor.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDrag, SlotSheetComponent],
  host: { class: 'flex flex-col gap-4' },
})
export class KnockoutEditorComponent {
  readonly store = inject(AdminTournamentService);
  private api = inject(AdminApiService);

  readonly stage = input.required<Stage>();
  readonly sides = ['home', 'away'] as const;
  readonly formatTime = formatTime;
  readonly slotKey = slotKey;

  readonly swap = new SwapDrag(
    'slot',
    () => !this.store.busy(),
    (a, b) =>
      this.store.run(
        () => this.api.knockoutSwap(this.store.id()!, slotOf(a), slotOf(b)),
        'Getauscht.'
      )
  );

  private readonly matches = computed(() =>
    stageMatches(this.store.snapshot()?.matches ?? [], this.stage().id)
  );

  /** The rounds of the main bracket, the third-place match and the other placement games. */
  readonly rounds = computed<BracketRound[]>(() => {
    const matches = this.matches();
    const third = matches.filter((match) => placeOf(match) === 3);
    return [
      ...mainRounds(matches),
      ...(third.length ? [{ name: 'Spiel um Platz 3', matches: third }] : []),
      ...placementBlocks(matches),
    ];
  });

  /** The slot whose actions are open. */
  readonly editing = signal<KnockoutSlot | null>(null);
  readonly editMatch = computed(() => {
    const slot = this.editing();
    return slot ? (this.matches().find((match) => match.id === slot.match) ?? null) : null;
  });

  editable(match: Match) {
    return match.status === 'scheduled';
  }

  open(match: Match, side: Side) {
    this.editing.set({ match: match.id, side });
  }

  close() {
    this.editing.set(null);
  }

  private async change(action: (slot: KnockoutSlot) => Promise<unknown>, message: string) {
    const slot = this.editing();
    if (!slot) return;
    const done = await this.store.run(async () => (await action(slot)) ?? true, message);
    if (done) this.close();
  }

  setTeam(team: string) {
    void this.change(
      (slot) => this.api.knockoutSet(this.store.id()!, slot, team),
      'Team eingesetzt.'
    );
  }

  setBye() {
    void this.change(
      (slot) => this.api.knockoutSet(this.store.id()!, slot, 'bye'),
      'Freilos gesetzt.'
    );
  }

  reset() {
    void this.change((slot) => this.api.knockoutReset(this.store.id()!, slot), 'Zurückgesetzt.');
  }
}
