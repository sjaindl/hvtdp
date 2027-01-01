import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { ThemeToggleComponent } from '@hvtdp/ui/theme-toggle/theme-toggle.component';
import { AuthService } from '../auth/auth.service';
import { BrandService } from '../shared/brand.service';
import { SettingsApiService } from '../shared/settings-api.service';

/**
 * Navy top bar (logo, account, theme, logout) and the section tabs above the pages. Reads the settings' look once, so
 * a change made elsewhere shows after a reload.
 */
@Component({
  selector: 'app-shell',
  templateUrl: './shell.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, ThemeToggleComponent],
})
export class ShellComponent {
  readonly auth = inject(AuthService);
  private router = inject(Router);
  private brand = inject(BrandService);
  private settingsApi = inject(SettingsApiService);

  /** The sections; everything else (`/neu`, `/import`, `/:documentId`) belongs to the invoices. */
  constructor() {
    this.settingsApi.get().then(
      (settings) => this.brand.apply(settings),
      // The cached look stays; the pages report their own errors.
      () => undefined
    );
  }

  readonly sections = [
    { path: '/', label: 'Rechnungen' },
    { path: '/kunden', label: 'Kunden' },
    { path: '/zahlungsbedingungen', label: 'Zahlungsbedingungen' },
    { path: '/vorlagen', label: 'Vorlagen' },
    { path: '/einstellungen', label: 'Einstellungen' },
    { path: '/api', label: 'API' },
  ];
  private url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url)
    ),
    { initialValue: this.router.url }
  );
  readonly section = computed(
    () =>
      this.sections.find((section) => section.path !== '/' && this.url().startsWith(section.path))
        ?.path ?? '/'
  );

  logout() {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
