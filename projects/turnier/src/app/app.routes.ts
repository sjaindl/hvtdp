import { Routes } from '@angular/router';

/** Hash routing like the club website, so the static nginx site needs no rewrite rules. */
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./home/home.component').then((m) => m.HomeComponent),
    title: 'Turnierplaner · HV TDP Stainz',
  },
  { path: '**', redirectTo: '' },
];
