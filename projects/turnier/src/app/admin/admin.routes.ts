import { Routes } from '@angular/router';

import { adminGuard, authGuard, loginGuard } from './auth/auth.guard';

const TITLE = 'Turnierplaner Admin';

/**
 * Admin (spielplan-admin.hvtdpstainz.at, locally under /#/admin): the tournament list and, per tournament
 * (`:id` = documentId), settings, teams, draw, schedule, live entry and results — for the Turnierleitung. The
 * Kantinenwertung (`kantine`, `kantine/:id`) is open to Kantine accounts too; they see nothing else.
 */
export const adminRoutes: Routes = [
  {
    path: 'login',
    canActivate: [loginGuard],
    loadComponent: () => import('./login/login.component').then((m) => m.LoginComponent),
    title: `Anmelden · ${TITLE}`,
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shell/admin-shell.component').then((m) => m.AdminShellComponent),
    children: [
      {
        path: '',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/tournaments/tournaments.component').then((m) => m.TournamentsComponent),
        title: `Turniere · ${TITLE}`,
      },
      {
        path: 'kantine',
        loadComponent: () =>
          import('./pages/canteen/canteen-list.component').then((m) => m.CanteenListComponent),
        title: `Kantinenwertung · ${TITLE}`,
      },
      {
        path: 'kantine/:id',
        loadComponent: () =>
          import('./pages/canteen/canteen.component').then((m) => m.CanteenComponent),
        title: `Kantinenwertung · ${TITLE}`,
      },
      {
        path: 'neu',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/settings/settings.component').then((m) => m.SettingsComponent),
        data: { create: true },
        title: `Neues Turnier · ${TITLE}`,
      },
      {
        path: ':id',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./scope/admin-scope.component').then((m) => m.AdminScopeComponent),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'einstellungen' },
          {
            path: 'einstellungen',
            loadComponent: () =>
              import('./pages/settings/settings.component').then((m) => m.SettingsComponent),
            title: `Einstellungen · ${TITLE}`,
          },
          {
            path: 'teams',
            loadComponent: () =>
              import('./pages/teams/admin-teams.component').then((m) => m.AdminTeamsComponent),
            title: `Teams & Spieler · ${TITLE}`,
          },
          {
            path: 'auslosung',
            loadComponent: () =>
              import('./pages/draw/admin-draw.component').then((m) => m.AdminDrawComponent),
            title: `Auslosung · ${TITLE}`,
          },
          {
            path: 'spielplan',
            loadComponent: () =>
              import('./pages/schedule/admin-schedule.component').then(
                (m) => m.AdminScheduleComponent
              ),
            title: `Spielplan · ${TITLE}`,
          },
          {
            path: 'live',
            loadComponent: () =>
              import('./pages/live/live-entry.component').then((m) => m.LiveEntryComponent),
            title: `Live-Erfassung · ${TITLE}`,
          },
          {
            path: 'live/:match',
            loadComponent: () =>
              import('./pages/live/live-entry.component').then((m) => m.LiveEntryComponent),
            title: `Live-Erfassung · ${TITLE}`,
          },
          {
            path: 'ergebnisse',
            loadComponent: () =>
              import('./pages/results/results.component').then((m) => m.ResultsComponent),
            title: `Tabelle & Stats · ${TITLE}`,
          },
          { path: '**', redirectTo: 'einstellungen' },
        ],
      },
    ],
  },
];
