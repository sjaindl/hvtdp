import { ChangeDetectionStrategy, Component } from '@angular/core';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { PageIntroComponent } from '@hvtdp/ui/page-intro/page-intro.component';

/** Start page; shows the current tournament once the tournament pages exist (phase 3). */
@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageIntroComponent, EmptyStateComponent],
})
export class HomeComponent {}
