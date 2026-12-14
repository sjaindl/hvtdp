import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AdminAuthService } from './admin-auth.service';

/** Admin pages need a login; the login page returns to the requested page (`?r=`). */
export const authGuard: CanActivateFn = (_route, state) =>
  inject(AdminAuthService).loggedIn() ||
  inject(Router).createUrlTree(['/admin/login'], { queryParams: { r: state.url } });

/** The login page is skipped when already logged in. */
export const loginGuard: CanActivateFn = () =>
  !inject(AdminAuthService).loggedIn() || inject(Router).createUrlTree(['/admin']);

/** The tournament pages are for the Turnierleitung; Kantine accounts go to their Kantine page. */
export const adminGuard: CanActivateFn = () =>
  inject(AdminAuthService).isAdmin() || inject(Router).createUrlTree(['/admin/kantine']);
