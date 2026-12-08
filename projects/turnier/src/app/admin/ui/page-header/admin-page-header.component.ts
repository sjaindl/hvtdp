import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Title bar of an admin page: context line ("Admin", tournament name) and title, actions projected on the right. */
@Component({
  selector: 'app-admin-page-header',
  templateUrl: './admin-page-header.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPageHeaderComponent {
  readonly context = input<string | null>(null);
  readonly title = input.required<string>();
}
