import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { environment } from '@hvtdp/environment';
import { AuthService } from './auth.service';

/**
 * Adds the JWT to the requests to the invoices Strapi (and only there; everything in this app needs the login).
 * A 401 means the token expired or the account was blocked: logged out and sent to the login, which returns to
 * the current page afterwards.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.token();
  if (
    !token ||
    !request.url.startsWith(`${environment.invoicesCmsUrl}/`) ||
    request.headers.has('Authorization')
  ) {
    return next(request);
  }
  return next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && auth.token() === token) {
        auth.logout();
        void router.navigate(['/login'], { queryParams: { r: router.url } });
      }
      return throwError(() => error);
    })
  );
};
