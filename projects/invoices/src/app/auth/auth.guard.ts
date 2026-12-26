import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService } from './auth.service';

/** Every page needs a login; the login page returns to the requested page (`?r=`). */
export const authGuard: CanActivateFn = (_route, state) =>
  inject(AuthService).loggedIn() ||
  inject(Router).createUrlTree(['/login'], { queryParams: { r: state.url } });

/** The login page is skipped when already logged in. */
export const loginGuard: CanActivateFn = () =>
  !inject(AuthService).loggedIn() || inject(Router).createUrlTree(['/']);
