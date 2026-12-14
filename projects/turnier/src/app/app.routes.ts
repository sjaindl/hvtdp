import { Routes } from '@angular/router';

import { adminHostMatch } from './admin/admin-host';
import { currentTournamentGuard } from './tournament/current-tournament.guard';

const page = (path: string, load: Routes[number]['loadComponent']) => ({
  path,
  loadComponent: load,
});

/**
 * Hash routing like the club website, so the static nginx site needs no rewrite rules.
 * `/` opens the current tournament (or the list), `/:slug/<tab>` are the pages of a tournament, `/admin/…` is
 * the admin (only on the admin host and locally).
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [currentTournamentGuard], children: [] },
  {
    path: 'admin',
    canMatch: [adminHostMatch],
    loadChildren: () => import('./admin/admin.routes').then((m) => m.adminRoutes),
  },
  {
    path: 'turniere',
    loadComponent: () =>
      import('./tournament/list/tournament-list.component').then((m) => m.TournamentListComponent),
    title: 'Turniere · Turnierplaner',
  },
  {
    path: ':slug',
    loadComponent: () =>
      import('./tournament/shell/tournament-shell.component').then(
        (m) => m.TournamentShellComponent
      ),
    children: [
      page('', () =>
        import('./tournament/pages/overview/overview.component').then((m) => m.OverviewComponent)
      ),
      page('teams', () =>
        import('./tournament/pages/teams/teams.component').then((m) => m.TeamsComponent)
      ),
      page('auslosung', () =>
        import('./tournament/pages/draw/draw.component').then((m) => m.DrawComponent)
      ),
      page('spielplan', () =>
        import('./tournament/pages/schedule/schedule.component').then((m) => m.ScheduleComponent)
      ),
      page('tabelle', () =>
        import('./tournament/pages/standings/standings.component').then((m) => m.StandingsComponent)
      ),
      page('statistiken', () =>
        import('./tournament/pages/stats/stats.component').then((m) => m.StatsComponent)
      ),
      page('kantine', () =>
        import('./tournament/pages/canteen/canteen.component').then((m) => m.CanteenComponent)
      ),
      page('livestream', () =>
        import('./tournament/pages/livestream/livestream.component').then(
          (m) => m.LivestreamComponent
        )
      ),
      { path: '**', redirectTo: '' },
    ],
  },
  { path: '**', redirectTo: '' },
];
