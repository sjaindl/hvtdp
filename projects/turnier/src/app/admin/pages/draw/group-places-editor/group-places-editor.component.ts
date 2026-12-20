import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { CdkDrag } from '@angular/cdk/drag-drop';

import { Stage } from '../../../../tournament/tournament.model';
import { AdminApiService } from '../../../admin-api.service';
import { GroupPlace } from '../../../admin.model';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { SlotSheetComponent } from '../../../ui/slot-sheet/slot-sheet.component';
import { SwapDrag } from '../../../ui/swap-drag';

const placeKey = (place: GroupPlace) => `${place.group}:${place.index}`;
const placeOf = (key: string): GroupPlace => {
  const [group, index] = key.split(':');
  return { group, index: Number(index) };
};

/**
 * Groups of a second group stage (Zwischenrunde) before it starts, for when a team withdraws or goes home: swap
 * two places (drag one onto the other or tap both, also across groups), put another team into a place, give it
 * a Freilos (the group plays without it) or reset it to its placeholder. Locked once a match of the stage started.
 */
@Component({
  selector: 'app-group-places-editor',
  templateUrl: './group-places-editor.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDrag, SlotSheetComponent],
  host: { class: 'flex flex-col gap-4' },
})
export class GroupPlacesEditorComponent {
  readonly store = inject(AdminTournamentService);
  private api = inject(AdminApiService);

  readonly stage = input.required<Stage>();
  readonly placeKey = placeKey;

  readonly swap = new SwapDrag(
    'place',
    () => !this.locked() && !this.store.busy(),
    (a, b) =>
      this.store.run(
        () => this.api.groupSwap(this.store.id()!, placeOf(a), placeOf(b)),
        'Getauscht.'
      )
  );

  readonly groups = computed(() => this.stage().groups.filter((group) => group.places));

  /** The stage has started: a match is live or finished. */
  readonly locked = computed(() =>
    (this.store.snapshot()?.matches ?? []).some(
      (match) => match.stage === this.stage().id && match.status !== 'scheduled'
    )
  );

  /** The place whose actions are open. */
  readonly editing = signal<GroupPlace | null>(null);
  readonly editPlace = computed(() => {
    const place = this.editing();
    if (!place) return null;
    const group = this.groups().find((entry) => entry.id === place.group);
    const info = group?.places?.[place.index];
    return group && info ? { group, info } : null;
  });

  open(group: string, index: number) {
    this.editing.set({ group, index });
  }

  close() {
    this.editing.set(null);
  }

  private async change(action: (place: GroupPlace) => Promise<unknown>, message: string) {
    const place = this.editing();
    if (!place) return;
    const done = await this.store.run(async () => (await action(place)) ?? true, message);
    if (done) this.close();
  }

  setTeam(team: string) {
    void this.change(
      (place) => this.api.groupPlace(this.store.id()!, place, team),
      'Team eingesetzt.'
    );
  }

  setBye() {
    void this.change(
      (place) => this.api.groupPlace(this.store.id()!, place, 'bye'),
      'Freilos gesetzt.'
    );
  }

  reset() {
    void this.change((place) => this.api.groupReset(this.store.id()!, place), 'Zurückgesetzt.');
  }
}
