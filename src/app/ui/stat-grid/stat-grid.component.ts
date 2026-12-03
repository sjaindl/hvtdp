import { Component, ChangeDetectionStrategy, input } from '@angular/core';

export interface Stat {
  value: number | string;
  label: string;
}

/** Key figures next to a page intro (projected as its `aside`), e.g. "18 Spieler im Kader". */
@Component({
  selector: 'app-stat-grid',
  standalone: true,
  host: { class: 'grid grid-cols-3 gap-2.5 lg:w-[560px]' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stat-grid.component.html',
})
export class StatGridComponent {
  readonly stats = input.required<Stat[]>();
}
