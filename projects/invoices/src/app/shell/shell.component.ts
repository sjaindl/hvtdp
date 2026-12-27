import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';

import { ThemeToggleComponent } from '@hvtdp/ui/theme-toggle/theme-toggle.component';
import { AuthService } from '../auth/auth.service';

/** Navy top bar (logo, account, theme, logout) above the pages. */
@Component({
  selector: 'app-shell',
  templateUrl: './shell.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, ThemeToggleComponent],
})
export class ShellComponent {
  readonly auth = inject(AuthService);
  private router = inject(Router);

  logout() {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
