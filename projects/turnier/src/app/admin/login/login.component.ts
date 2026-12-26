import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import { ThemeToggleComponent } from '@hvtdp/ui/theme-toggle/theme-toggle.component';
import { publicUrl } from '../admin-host';
import { AdminAuthService, LoginError } from '../auth/admin-auth.service';

/**
 * Login of the Turnier-Admins (design: "Turnierplaner Admin / Login"). Accounts are Strapi users with the role
 * Turnier-Admin; after the login it returns to the page in `?r=` (set by the auth guard and the interceptor).
 */
@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ThemeToggleComponent],
})
export class LoginComponent {
  private auth = inject(AdminAuthService);
  private router = inject(Router);

  /** Return URL from the query (`?r=`). */
  readonly r = input<string>();

  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required]],
    password: ['', [Validators.required]],
  });
  readonly error = signal<string | null>(null);
  readonly pending = signal(false);
  readonly showPassword = signal(false);
  readonly publicHome = publicUrl(inject(DOCUMENT).location, '/');

  async submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Bitte E-Mail und Passwort eingeben.');
      return;
    }
    this.pending.set(true);
    this.error.set(null);
    try {
      const { email, password } = this.form.getRawValue();
      await this.auth.login(email, password);
      const target = this.r();
      await this.router.navigateByUrl(target?.startsWith('/admin') ? target : '/admin');
    } catch (error) {
      this.error.set(error instanceof LoginError ? error.message : 'Anmeldung fehlgeschlagen.');
    } finally {
      this.pending.set(false);
    }
  }
}
