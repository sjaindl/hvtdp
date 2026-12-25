import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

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
import { SlotEditor } from '../../../ui/slot-editor';
import { SlotRowComponent } from '../../../ui/slot-row/slot-row.component';
import { SlotSheetComponent } from '../../../ui/slot-sheet/slot-sheet.component';

const slotKey = (slot: KnockoutSlot) => `${slot.match}:${slot.side}`;
const slotOf = (key: string): KnockoutSlot => {
  const [match, side] = key.split(':');
  return { match, side: side as Side };
};
const SIDES = ['home', 'away'] as const;

/**
 * Same round, and both in the main bracket or both placement games, like Strapi's `sameRound`: only such slots can
 * be swapped. All placement games of a round count as one on purpose, whatever their block (Platz 3, 5 and 7 after
 * the semi-finals as well), so the admin decides who plays where.
 */
const sameRound = (a: Match, b: Match) =>
  a.round === b.round && (placeOf(a) === null) === (placeOf(b) === null);

/**
 * KO stage after the draw, for when a team withdraws or goes home or a pairing should be different: swap two slots
 * of a round (drag one onto the other or tap both; all placement games of a round count as one, so e.g. the
 * quarter-final losers can be moved between Platz 5 and Platz 7), put another team into a slot, give it a Freilos (the opponent goes through without
 * playing) or reset it to its placeholder. Slots of matches that have started are locked.
 */
@Component({
  selector: 'app-knockout-editor',
  templateUrl: './knockout-editor.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SlotRowComponent, SlotSheetComponent],
  host: { class: 'flex flex-col gap-4' },
})
export class KnockoutEditorComponent {
  readonly store = inject(AdminTournamentService);
  private api = inject(AdminApiService);

  readonly stage = input.required<Stage>();
  readonly sides = SIDES;
  readonly formatTime = formatTime;
  readonly slotKey = slotKey;

  private readonly matches = computed(() =>
    stageMatches(this.store.snapshot()?.matches ?? [], this.stage().id)
  );

  readonly slots = new SlotEditor<KnockoutSlot>({
    attribute: 'slot',
    key: slotKey,
    slot: slotOf,
    editable: (slot) => {
      const match = this.matchOf(slot);
      return !!match && this.editable(match);
    },
    compatible: (a, b) => {
      const first = this.matchOf(a);
      const second = this.matchOf(b);
      return !!first && !!second && sameRound(first, second);
    },
    swap: (a, b) => this.api.knockoutSwap(this.store.id()!, a, b),
    set: (slot, team) => this.api.knockoutSet(this.store.id()!, slot, team),
    reset: (slot) => this.api.knockoutReset(this.store.id()!, slot),
  });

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

  readonly editMatch = computed(() => {
    const slot = this.slots.editing();
    return slot ? this.matchOf(slot) : null;
  });

  /** Teams in the other slots of the open slot's round: they cannot be put in. */
  readonly taken = computed(() => {
    const slot = this.slots.editing();
    const target = slot && this.matchOf(slot);
    if (!slot || !target) return [];
    return this.matches()
      .filter((match) => sameRound(match, target))
      .flatMap((match) =>
        SIDES.filter((side) => !(match.id === slot.match && side === slot.side)).map(
          (side) => match[side].team
        )
      )
      .filter((team): team is string => !!team);
  });

  private matchOf(slot: KnockoutSlot) {
    return this.matches().find((match) => match.id === slot.match) ?? null;
  }

  editable(match: Match) {
    return match.status === 'scheduled';
  }
}
