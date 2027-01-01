import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '@hvtdp/environment';
import { BrandService } from '../shared/brand.service';
import { InvoiceSettings } from '../shared/settings.model';

export interface InvoiceUser {
  username: string;
  email: string;
}

interface Session {
  jwt: string;
  user: InvoiceUser;
}

const STORAGE_KEY = 'hvtdp-invoices-session';

/** Login failures with the message shown on the login page. */
export class LoginError extends Error {}

function readSession(): Session | null {
  try {
    const session = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Session | null;
    return session?.jwt && session.user ? session : null;
  } catch {
    return null;
  }
}

function writeSession(session: Session | null) {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Without storage the login lasts until the page is reloaded.
  }
}

/**
 * Login with an account of the invoices Strapi (users-permissions, `POST /api/auth/local`), JWT in localStorage;
 * `authInterceptor` adds it to the requests and logs out on 401. Only the role Rechnungen gets in: the login
 * reads the settings (`GET /api/invoice-setting`) with the new token, other roles get a 403; their look applies.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private brand = inject(BrandService);
  private session = signal<Session | null>(readSession());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.jwt ?? null);
  readonly loggedIn = computed(() => this.session() !== null);

  async login(identifier: string, password: string) {
    let session: Session;
    try {
      const response = await firstValueFrom(
        this.http.post<{ jwt: string; user: InvoiceUser }>(
          `${environment.invoicesCmsUrl}/api/auth/local`,
          { identifier: identifier.trim(), password }
        )
      );
      session = {
        jwt: response.jwt,
        user: { username: response.user.username, email: response.user.email },
      };
    } catch (error) {
      throw new LoginError(this.loginMessage(error));
    }

    try {
      const { data } = await firstValueFrom(
        this.http.get<{ data: InvoiceSettings }>(
          `${environment.invoicesCmsUrl}/api/invoice-setting`,
          {
            headers: new HttpHeaders({ Authorization: `Bearer ${session.jwt}` }),
          }
        )
      );
      this.brand.apply(data);
    } catch (error) {
      throw new LoginError(
        error instanceof HttpErrorResponse && error.status === 403
          ? 'Dieses Konto hat keine Rechte für die Rechnungen.'
          : this.loginMessage(error)
      );
    }

    this.session.set(session);
    writeSession(session);
  }

  logout() {
    this.session.set(null);
    writeSession(null);
  }

  private loginMessage(error: unknown) {
    if (!(error instanceof HttpErrorResponse) || error.status === 0) {
      return 'Keine Verbindung zum Server. Bitte versuche es gleich noch einmal.';
    }
    if (error.status === 400 || error.status === 401) return 'E-Mail oder Passwort falsch.';
    if (error.status === 429) return 'Zu viele Versuche. Bitte warte eine Minute.';
    return `Anmeldung fehlgeschlagen (Serverfehler ${error.status}).`;
  }
}
