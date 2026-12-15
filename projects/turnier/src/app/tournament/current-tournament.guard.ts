import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { isAdminOnlyHost } from '../admin/admin-host';
import { currentTournament } from '@hvtdp/shared/tournament';
import { TournamentListService } from './tournament-list.service';

/**
 * The start page opens the current tournament directly; without one it shows the list of all tournaments. On
 * spielplan-admin.… it opens the admin.
 */
export const currentTournamentGuard: CanActivateFn = () => {
  const router = inject(Router);
  if (isAdminOnlyHost(inject(DOCUMENT).location.hostname)) return router.createUrlTree(['/admin']);
  return inject(TournamentListService).tournaments$.pipe(
    map((list) => {
      const current = currentTournament(list);
      return router.createUrlTree(current ? ['/', current.slug] : ['/turniere']);
    }),
    catchError(() => of(router.createUrlTree(['/turniere'])))
  );
};
