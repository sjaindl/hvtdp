import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { ThemeToggleComponent } from '@hvtdp/ui/theme-toggle/theme-toggle.component';
import { AuthService } from '../auth/auth.service';

/** Navy top bar (logo, account, theme, logout) and the section tabs above the pages. */
@Component({
  selector: 'app-shell',
  templateUrl: './shell.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, ThemeToggleComponent],
})
export class ShellComponent {
  readonly auth = inject(AuthService);
  private router = inject(Router);

  /** The sections; everything else (`/neu`, `/import`, `/:documentId`) belongs to the invoices. */
  readonly sections = [
    { path: '/', label: 'Rechnungen' },
    { path: '/kunden', label: 'Kunden' },
    { path: '/auswertung', label: 'Auswertung' },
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
