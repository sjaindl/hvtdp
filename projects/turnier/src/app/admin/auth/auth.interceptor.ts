import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { environment } from '@hvtdp/environment';
import { AdminAuthService } from './admin-auth.service';

/** Marks a request of the admin (`AdminApiService`); only those carry the JWT. */
export const ADMIN_REQUEST = new HttpContextToken(() => false);

/**
 * Adds the admin's JWT to the admin's requests to the CMS (and only there). Public requests (the live snapshot,
 * the tournament list) stay anonymous even while someone is logged in on the same host, so Strapi answers them
 * with the Public role and an expired token can't throw a visitor out to the login. A 401 means the token expired
 * or the account was blocked: the admin is logged out and sent to the login, which returns to the current page
 * afterwards.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AdminAuthService);
  const router = inject(Router);
  const token = auth.token();
  if (
    !token ||
    !request.context.get(ADMIN_REQUEST) ||
    !request.url.startsWith(`${environment.cmsUrl}/`) ||
    request.headers.has('Authorization')
  ) {
    return next(request);
  }
  return next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && auth.token() === token) {
        auth.logout();
        void router.navigate(['/admin/login'], { queryParams: { r: router.url } });
      }
      return throwError(() => error);
    })
  );
};
