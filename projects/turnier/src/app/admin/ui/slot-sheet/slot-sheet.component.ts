import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Team } from '../../../tournament/tournament.model';
import { AdminSheetComponent } from '../sheet/admin-sheet.component';

/**
 * Sheet for one planned place after the draw (KO slot, place of a Zwischenrunde): put another team into it, give
 * it a Freilos or reset it to its placeholder (only offered when `manual`).
 */
@Component({
  selector: 'app-slot-sheet',
  templateUrl: './slot-sheet.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, AdminSheetComponent],
})
export class SlotSheetComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly teams = input.required<Team[]>();
  /** The team the place holds now. */
  readonly current = input<string | null>(null);
  readonly bye = input(false);
  readonly manual = input(false);
  readonly busy = input(false);
  /** What a Freilos means here. */
  readonly byeHint = input.required<string>();

  readonly setTeam = output<string>();
  readonly setBye = output<void>();
  readonly restore = output<void>();
  readonly closed = output<void>();

  readonly sortedTeams = computed(() =>
    [...this.teams()].sort((a, b) => a.name.localeCompare(b.name, 'de'))
  );
  readonly team = linkedSignal(() => this.current());

  submit() {
    const team = this.team();
    if (team) this.setTeam.emit(team);
  }
}
