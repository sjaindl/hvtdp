import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { ThemeService } from '@hvtdp/ui/theme/theme.service';

/**
 * Light/dark switch. The header, the admin sidebar, the top bars and the login page color it differently, so
 * the classes of the button and the icon come in as inputs.
 */
@Component({
  selector: 'app-theme-toggle',
  templateUrl: './theme-toggle.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
})
export class ThemeToggleComponent {
  readonly themeService = inject(ThemeService);

  readonly buttonClass = input('icon-btn');
  readonly iconClass = input('text-xl');

  readonly dark = computed(() => this.themeService.theme() === 'dark');
}
