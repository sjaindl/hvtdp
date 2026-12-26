import { Routes } from '@angular/router';

import { authGuard, loginGuard } from './auth/auth.guard';

/** Hash routing like the other apps, so the static nginx site needs no rewrite rules. Everything needs a login. */
export const routes: Routes = [
  {
    path: 'login',
    canActivate: [loginGuard],
    loadComponent: () => import('./login/login.component').then((m) => m.LoginComponent),
    title: 'Anmelden · Rechnungen',
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shell/shell.component').then((m) => m.ShellComponent),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./list/invoice-list.component').then((m) => m.InvoiceListComponent),
        title: 'Rechnungen',
      },
      {
        path: 'neu',
        loadComponent: () =>
          import('./editor/invoice-editor.component').then((m) => m.InvoiceEditorComponent),
        title: 'Neue Rechnung · Rechnungen',
      },
      {
        path: 'import',
        loadComponent: () =>
          import('./import/invoice-import.component').then((m) => m.InvoiceImportComponent),
        title: 'Importieren · Rechnungen',
      },
      {
        path: ':documentId',
        loadComponent: () =>
          import('./editor/invoice-editor.component').then((m) => m.InvoiceEditorComponent),
        title: 'Rechnung · Rechnungen',
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
