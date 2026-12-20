import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { Stage } from '../../../../tournament/tournament.model';
import { AdminApiService } from '../../../admin-api.service';
import { GroupPlace } from '../../../admin.model';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { SlotEditor } from '../../../ui/slot-editor';
import { SlotRowComponent } from '../../../ui/slot-row/slot-row.component';
import { SlotSheetComponent } from '../../../ui/slot-sheet/slot-sheet.component';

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
  imports: [SlotRowComponent, SlotSheetComponent],
  host: { class: 'flex flex-col gap-4' },
})
export class GroupPlacesEditorComponent {
  readonly store = inject(AdminTournamentService);
  private api = inject(AdminApiService);

  readonly stage = input.required<Stage>();
  readonly placeKey = placeKey;

  readonly slots = new SlotEditor<GroupPlace>({
    attribute: 'place',
    key: placeKey,
    slot: placeOf,
    editable: () => !this.locked(),
    swap: (a, b) => this.api.groupSwap(this.store.id()!, a, b),
    set: (place, team) => this.api.groupPlace(this.store.id()!, place, team),
    reset: (place) => this.api.groupReset(this.store.id()!, place),
  });

  readonly groups = computed(() => this.stage().groups.filter((group) => group.places));

  /** The stage has started: a match is live or finished. */
  readonly locked = computed(() =>
    (this.store.snapshot()?.matches ?? []).some(
      (match) => match.stage === this.stage().id && match.status !== 'scheduled'
    )
  );

  readonly editPlace = computed(() => {
    const place = this.slots.editing();
    if (!place) return null;
    const group = this.groups().find((entry) => entry.id === place.group);
    const info = group?.places?.[place.index];
    return group && info ? { group, info } : null;
  });

  /** Teams in the other places of the stage: they cannot be put in. */
  readonly taken = computed(() => {
    const place = this.slots.editing();
    if (!place) return [];
    return this.groups()
      .flatMap((group) =>
        (group.places ?? [])
          .filter((_, index) => !(group.id === place.group && index === place.index))
          .map((info) => info.team)
      )
      .filter((team): team is string => !!team);
  });
}
