import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CdkDrag } from '@angular/cdk/drag-drop';

import { SwapDrag } from '../swap-drag';

/**
 * One planned slot after the draw (KO slot, place of a Zwischenrunde): drag it onto another or tap both to swap,
 * ⋮ opens its sheet. Locked slots carry no `data-<attribute>`, so nothing can be dropped on them.
 */
@Component({
  selector: 'app-slot-row',
  templateUrl: './slot-row.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDrag],
  host: { class: 'flex items-center gap-1' },
})
export class SlotRowComponent {
  readonly key = input.required<string>();
  readonly label = input.required<string>();
  readonly team = input<string | null>(null);
  readonly manual = input(false);
  readonly locked = input(false);
  readonly busy = input(false);
  readonly swap = input.required<SwapDrag>();
  /** `data-<attribute>` for the drop hit test of `swap`. */
  readonly attribute = input.required<string>();
  /** Background of the idle slot. */
  readonly background = input('bg-white');

  readonly edit = output<void>();
}
