import { effect, inject, signal } from '@angular/core';

import { AdminTournamentService } from '../admin-tournament.service';
import { SwapDrag } from './swap-drag';

/** How the slots of one editor are addressed and changed. */
export interface SlotEditorConfig<T> {
  /** `data-<attribute>` of the slot rows, for the drop hit test. */
  attribute: string;
  key: (slot: T) => string;
  slot: (key: string) => T;
  /** The slot can still be changed (its match or stage has not started). */
  editable: (slot: T) => boolean;
  /** Two slots can be swapped with each other (default: any two). */
  compatible?: (a: T, b: T) => boolean;
  swap: (a: T, b: T) => Promise<unknown>;
  /** Puts a team (documentId) or a Freilos (`'bye'`) into a slot. */
  set: (slot: T, team: string) => Promise<unknown>;
  reset: (slot: T) => Promise<unknown>;
}

/**
 * Editing the planned slots of a stage after the draw (KO slots, places of a Zwischenrunde): swapping two by drag
 * & drop or tapping, and the actions of the slot sheet. When a reloaded snapshot shows that the open or the picked
 * slot can no longer be changed (its match started on another device), the sheet closes and the pick is dropped.
 * Build it in an injection context.
 */
export class SlotEditor<T> {
  private readonly store = inject(AdminTournamentService);

  /** The slot whose sheet is open. */
  readonly editing = signal<T | null>(null);
  readonly swap: SwapDrag;

  constructor(private readonly config: SlotEditorConfig<T>) {
    const compatible = config.compatible;
    this.swap = new SwapDrag(
      config.attribute,
      () => !this.store.busy(),
      (a, b) => this.store.run(() => config.swap(config.slot(a), config.slot(b)), 'Getauscht.'),
      compatible ? (a, b) => compatible(config.slot(a), config.slot(b)) : undefined
    );
    effect(() => {
      const slot = this.editing();
      if (slot && !config.editable(slot)) this.editing.set(null);
      const picked = this.swap.picked();
      if (picked && !config.editable(config.slot(picked))) this.swap.picked.set(null);
    });
  }

  open(slot: T) {
    this.editing.set(slot);
  }

  close() {
    this.editing.set(null);
  }

  private async change(action: (slot: T) => Promise<unknown>, message: string) {
    const slot = this.editing();
    if (!slot) return;
    const done = await this.store.run(async () => (await action(slot)) ?? true, message);
    if (done) this.close();
  }

  setTeam(team: string) {
    void this.change((slot) => this.config.set(slot, team), 'Team eingesetzt.');
  }

  setBye() {
    void this.change((slot) => this.config.set(slot, 'bye'), 'Freilos gesetzt.');
  }

  reset() {
    void this.change((slot) => this.config.reset(slot), 'Zurückgesetzt.');
  }
}
