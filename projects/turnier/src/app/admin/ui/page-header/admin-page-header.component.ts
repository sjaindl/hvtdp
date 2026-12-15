import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { ThemeToggleComponent } from '../../../ui/theme-toggle/theme-toggle.component';

/**
 * Title bar of an admin page: context line ("Admin", tournament name) and title, actions projected on the right,
 * followed by the light/dark switch.
 */
@Component({
  selector: 'app-admin-page-header',
  templateUrl: './admin-page-header.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ThemeToggleComponent],
})
export class AdminPageHeaderComponent {
  readonly context = input<string | null>(null);
  readonly title = input.required<string>();
}
