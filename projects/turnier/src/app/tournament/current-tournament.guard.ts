import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { TournamentListService, currentTournament } from './tournament-list.service';

/** The start page opens the current tournament directly; without one it shows the list of all tournaments. */
export const currentTournamentGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(TournamentListService).tournaments$.pipe(
    map((list) => {
      const current = currentTournament(list);
      return router.createUrlTree(current ? ['/', current.slug] : ['/turniere']);
    }),
    catchError(() => of(router.createUrlTree(['/turniere'])))
  );
};
