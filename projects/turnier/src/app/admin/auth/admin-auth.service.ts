import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '@hvtdp/environment';
import { Presets } from '../admin.model';

export interface AdminUser {
  username: string;
  email: string;
}

/** `admin`: Turnierleitung (everything); `canteen`: only the Kantinenwertung. */
export type AdminRole = 'admin' | 'canteen';

interface Session {
  jwt: string;
  user: AdminUser;
  /** Missing in sessions from before the Kantine role: those were Turnier-Admins. */
  role?: AdminRole;
}

const STORAGE_KEY = 'hvtdp-turnier-session';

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
 * Login of the Turnier-Admins with their Strapi account (users-permissions, `POST /api/auth/local`). The JWT is
 * kept in localStorage, so a tablet at the pitch stays logged in for the whole tournament day; `authInterceptor`
 * adds it to the CMS requests and logs out on 401. Only accounts whose role may use the tournament actions get
 * in: the login checks `GET /api/tournaments/presets` with the new token (Turnier-Admin), else
 * `GET /api/tournaments/canteen` (role Kantine: only the Kantinenwertung); other roles get a 403 for both.
 */
@Injectable({ providedIn: 'root' })
export class AdminAuthService {
  private http = inject(HttpClient);
  private session = signal<Session | null>(readSession());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.jwt ?? null);
  readonly loggedIn = computed(() => this.session() !== null);
  readonly role = computed<AdminRole>(() => this.session()?.role ?? 'admin');
  readonly isAdmin = computed(() => this.role() === 'admin');
  /** The sport templates, loaded with the role check at login (or later by the admin pages). */
  readonly presets = signal<Presets | null>(null);

  async login(identifier: string, password: string) {
    let session: Session;
    try {
      const response = await firstValueFrom(
        this.http.post<{ jwt: string; user: AdminUser }>(`${environment.cmsUrl}/api/auth/local`, {
          identifier: identifier.trim(),
          password,
        })
      );
      session = {
        jwt: response.jwt,
        user: { username: response.user.username, email: response.user.email },
      };
    } catch (error) {
      throw new LoginError(this.loginMessage(error));
    }

    // The role decides what the account may see: Turnier-Admins get the templates, Kantine accounts only the
    // list of tournaments with a Kantinenwertung; other accounts are refused.
    const headers = new HttpHeaders({ Authorization: `Bearer ${session.jwt}` });
    try {
      const presets = await firstValueFrom(
        this.http.get<Presets>(`${environment.cmsUrl}/api/tournaments/presets`, { headers })
      );
      this.presets.set(presets);
      session.role = 'admin';
    } catch (error) {
      if (!(error instanceof HttpErrorResponse) || error.status !== 403) {
        throw new LoginError(this.loginMessage(error));
      }
      try {
        await firstValueFrom(
          this.http.get(`${environment.cmsUrl}/api/tournaments/canteen`, { headers })
        );
        session.role = 'canteen';
      } catch (canteenError) {
        throw new LoginError(
          canteenError instanceof HttpErrorResponse && canteenError.status === 403
            ? 'Dieses Konto hat keine Rechte für den Turnierplaner.'
            : this.loginMessage(canteenError)
        );
      }
    }

    this.session.set(session);
    writeSession(session);
  }

  logout() {
    this.session.set(null);
    this.presets.set(null);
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
