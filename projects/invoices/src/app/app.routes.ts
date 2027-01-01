import { Routes } from '@angular/router';

import { authGuard, loginGuard } from './auth/auth.guard';
import type { TemplateDesignerComponent } from './templates/template-designer.component';

/** Asks before unsaved changes in the template designer are lost. */
const leaveDesigner = (designer: TemplateDesignerComponent) => designer.canLeave();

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
        path: 'kunden',
        loadComponent: () =>
          import('./customers/customer-list.component').then((m) => m.CustomerListComponent),
        title: 'Kunden · Rechnungen',
      },
      {
        path: 'kunden/neu',
        loadComponent: () =>
          import('./customers/customer-editor.component').then((m) => m.CustomerEditorComponent),
        title: 'Neuer Kunde · Rechnungen',
      },
      {
        path: 'kunden/:documentId',
        loadComponent: () =>
          import('./customers/customer-editor.component').then((m) => m.CustomerEditorComponent),
        title: 'Kunde · Rechnungen',
      },
      {
        path: 'zahlungsbedingungen',
        loadComponent: () =>
          import('./payment-terms/payment-terms.component').then((m) => m.PaymentTermsComponent),
        title: 'Zahlungsbedingungen · Rechnungen',
      },
      {
        path: 'einstellungen',
        loadComponent: () =>
          import('./settings/settings.component').then((m) => m.SettingsComponent),
        title: 'Einstellungen · Rechnungen',
      },
      {
        path: 'auswertung',
        loadComponent: () => import('./reports/reports.component').then((m) => m.ReportsComponent),
        title: 'Auswertung · Rechnungen',
      },
      {
        path: 'vorlagen',
        loadComponent: () =>
          import('./templates/template-list.component').then((m) => m.TemplateListComponent),
        title: 'Vorlagen · Rechnungen',
      },
      {
        path: 'vorlagen/neu',
        canDeactivate: [leaveDesigner],
        loadComponent: () =>
          import('./templates/template-designer.component').then(
            (m) => m.TemplateDesignerComponent
          ),
        title: 'Neue Vorlage · Rechnungen',
      },
      {
        path: 'vorlagen/:documentId',
        canDeactivate: [leaveDesigner],
        loadComponent: () =>
          import('./templates/template-designer.component').then(
            (m) => m.TemplateDesignerComponent
          ),
        title: 'Vorlage · Rechnungen',
      },
      {
        path: 'api',
        loadComponent: () =>
          import('./api-docs/api-docs.component').then((m) => m.ApiDocsComponent),
        title: 'API · Rechnungen',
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
