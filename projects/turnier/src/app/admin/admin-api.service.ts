import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom, map } from 'rxjs';

import { environment } from '@hvtdp/environment';
import { Side } from '../tournament/tournament.model';
import {
  AdminSnapshot,
  CanteenSnapshot,
  CanteenTournament,
  ClubEventSummary,
  DrinkInput,
  GroupPlace,
  KnockoutSlot,
  MatchInput,
  Presets,
  StageInput,
  TeamInput,
  TournamentInput,
  TournamentOverview,
} from './admin.model';
import { ADMIN_REQUEST } from './auth/auth.interceptor';

const API = `${environment.cmsUrl}/api`;

type Params = Record<string, string>;

/** HttpClient whose requests are marked as the admin's, so `authInterceptor` adds the JWT. */
function adminHttp(http: HttpClient) {
  const context = () => new HttpContext().set(ADMIN_REQUEST, true);
  return {
    get: <T>(url: string, options: { params?: Params } = {}) =>
      http.get<T>(url, { ...options, context: context() }),
    post: <T>(url: string, body: unknown) => http.post<T>(url, body, { context: context() }),
    put: <T>(url: string, body: unknown) => http.put<T>(url, body, { context: context() }),
    delete: <T>(url: string) => http.delete<T>(url, { context: context() }),
  };
}

/**
 * Requests of the admin (roles Turnier-Admin and Kantine; marked for `authInterceptor`, which adds the JWT): the core CRUD of the
 * tournament types and the actions of the Strapi repo's tournament controllers (draw, schedule, live entry).
 * Every call resolves once Strapi has saved the change.
 */
@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private http = adminHttp(inject(HttpClient));

  private send<T>(request: Observable<T>) {
    return firstValueFrom(request);
  }

  private data<T>(request: Observable<{ data: T }>) {
    return this.send(request.pipe(map((response) => response.data)));
  }

  overview() {
    return this.data(this.http.get<{ data: TournamentOverview[] }>(`${API}/tournaments/overview`));
  }

  // Kantinenwertung (roles Kantine and Turnier-Admin)

  canteenTournaments() {
    return this.data(this.http.get<{ data: CanteenTournament[] }>(`${API}/tournaments/canteen`));
  }

  canteen(id: string) {
    return this.send(this.http.get<CanteenSnapshot>(`${API}/tournaments/${id}/canteen`));
  }

  book(id: string, data: { team: string; drink: string; quantity: number }) {
    return this.send(this.http.post(`${API}/tournaments/${id}/canteen/bookings`, data));
  }

  cancelBooking(id: string, booking: string) {
    return this.send(this.http.delete(`${API}/tournaments/${id}/canteen/bookings/${booking}`));
  }

  createDrink(data: DrinkInput) {
    return this.send(this.http.post(`${API}/tournament-drinks`, { data }));
  }

  updateDrink(id: string, data: Partial<DrinkInput>) {
    return this.send(this.http.put(`${API}/tournament-drinks/${id}`, { data }));
  }

  deleteDrink(id: string) {
    return this.send(this.http.delete(`${API}/tournament-drinks/${id}`));
  }

  presets() {
    return this.send(this.http.get<Presets>(`${API}/tournaments/presets`));
  }

  snapshot(id: string) {
    return this.send(this.http.get<AdminSnapshot>(`${API}/tournaments/${id}/admin`));
  }

  clubEvents() {
    return this.data(
      this.http.get<{ data: ClubEventSummary[] }>(`${API}/club-events`, {
        params: {
          'fields[0]': 'slug',
          'fields[1]': 'title',
          'sort[0]': 'title:asc',
          'pagination[pageSize]': '100',
        },
      })
    );
  }

  createTournament(data: Partial<TournamentInput>) {
    return this.data(
      this.http.post<{ data: { documentId: string; slug: string } }>(`${API}/tournaments`, { data })
    );
  }

  updateTournament(id: string, data: Partial<TournamentInput>) {
    return this.data(this.http.put<{ data: unknown }>(`${API}/tournaments/${id}`, { data }));
  }

  deleteTournament(id: string) {
    return this.send(this.http.delete(`${API}/tournaments/${id}`));
  }

  createStage(data: StageInput) {
    return this.data(this.http.post<{ data: unknown }>(`${API}/tournament-stages`, { data }));
  }

  updateStage(id: string, data: Partial<StageInput>) {
    return this.data(this.http.put<{ data: unknown }>(`${API}/tournament-stages/${id}`, { data }));
  }

  deleteStage(id: string) {
    return this.send(this.http.delete(`${API}/tournament-stages/${id}`));
  }

  createTeam(data: TeamInput) {
    return this.data(
      this.http.post<{ data: { documentId: string } }>(`${API}/tournament-teams`, { data })
    );
  }

  updateTeam(id: string, data: Partial<TeamInput>) {
    return this.data(this.http.put<{ data: unknown }>(`${API}/tournament-teams/${id}`, { data }));
  }

  deleteTeam(id: string) {
    return this.send(this.http.delete(`${API}/tournament-teams/${id}`));
  }

  importRegistrations(id: string) {
    return this.send(
      this.http.post<{ created: string[] }>(`${API}/tournaments/${id}/import-registrations`, {})
    );
  }

  drawStart(id: string, mode: 'live' | 'instant') {
    return this.send(this.http.post(`${API}/tournaments/${id}/draw`, { mode }));
  }

  drawNext(id: string) {
    return this.send(this.http.post(`${API}/tournaments/${id}/draw/next`, {}));
  }

  drawUndo(id: string) {
    return this.send(this.http.post(`${API}/tournaments/${id}/draw/undo`, {}));
  }

  drawSwap(id: string, a: string, b: string) {
    return this.send(this.http.post(`${API}/tournaments/${id}/draw/swap`, { a, b }));
  }

  drawConfirm(id: string) {
    return this.send(
      this.http.post<{ groups: number; matches: number }>(
        `${API}/tournaments/${id}/draw/confirm`,
        {}
      )
    );
  }

  drawReset(id: string) {
    return this.send(this.http.delete(`${API}/tournaments/${id}/draw`));
  }

  /** KO after the draw: swap two slots of a round. */
  knockoutSwap(id: string, a: KnockoutSlot, b: KnockoutSlot) {
    return this.send(this.http.post(`${API}/tournaments/${id}/knockout/swap`, { a, b }));
  }

  /** KO after the draw: put a team (id) or a Freilos ('bye') into a slot. */
  knockoutSet(id: string, slot: KnockoutSlot, team: string) {
    return this.send(this.http.post(`${API}/tournaments/${id}/knockout/slot`, { ...slot, team }));
  }

  /** KO after the draw: the slot's planned placeholder again. */
  knockoutReset(id: string, slot: KnockoutSlot) {
    return this.send(this.http.post(`${API}/tournaments/${id}/knockout/reset`, slot));
  }

  /** Zwischenrunde before it starts: swap two places of the stage. */
  groupSwap(id: string, a: GroupPlace, b: GroupPlace) {
    return this.send(this.http.post(`${API}/tournaments/${id}/groups/swap`, { a, b }));
  }

  /** Zwischenrunde before it starts: put a team (id) or a Freilos ('bye') into a place. */
  groupPlace(id: string, place: GroupPlace, team: string) {
    return this.send(this.http.post(`${API}/tournaments/${id}/groups/place`, { ...place, team }));
  }

  /** Zwischenrunde before it starts: the place's planned placeholder again. */
  groupReset(id: string, place: GroupPlace) {
    return this.send(this.http.post(`${API}/tournaments/${id}/groups/reset`, place));
  }

  reschedule(id: string) {
    return this.send(this.http.post(`${API}/tournaments/${id}/schedule`, {}));
  }

  /** Swaps the times and fields of two scheduled matches (ids). */
  matchSwap(id: string, a: string, b: string) {
    return this.send(this.http.post(`${API}/tournaments/${id}/schedule/swap`, { a, b }));
  }

  updateMatch(id: string, data: MatchInput) {
    return this.data(this.http.put<{ data: unknown }>(`${API}/tournament-matches/${id}`, { data }));
  }

  addEvent(
    matchId: string,
    event: { type: string; side: Side; player: string | null; minute: number | null }
  ) {
    return this.data(
      this.http.post<{ data: unknown }>(`${API}/tournament-matches/${matchId}/events`, event)
    );
  }

  removeEvent(matchId: string, eventId: number) {
    return this.data(
      this.http.delete<{ data: unknown }>(`${API}/tournament-matches/${matchId}/events/${eventId}`)
    );
  }

  /** `at`: the second a pause belongs to (half time); Strapi stops the elapsed time there even when it arrives late. */
  clock(matchId: string, action: 'start' | 'pause' | 'reset', at?: number) {
    return this.data(
      this.http.post<{ data: unknown }>(`${API}/tournament-matches/${matchId}/clock`, {
        action,
        ...(at === undefined ? {} : { at }),
      })
    );
  }
}
