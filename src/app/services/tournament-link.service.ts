import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  TournamentDay,
  TournamentStatus,
  addDays,
  currentTournament,
  today,
} from '../shared/tournament';

interface StrapiTournament extends TournamentDay {
  slug: string;
  name: string;
}

/** Link from an event page to its tournament in the Turnierplaner. */
export interface TournamentLink {
  name: string;
  url: string;
  label: string;
  live: boolean;
}

/**
 * Which tournaments belong to a page: those linked to a club event, or (Hallenturnier) by slug prefix such as
 * "hallenturnier-". Without either there is no link.
 */
export interface TournamentFilter {
  clubEvent?: string;
  slugPrefix?: string;
}

/** A finished tournament keeps its "Ergebnisse" link this long after its day. */
const RESULTS_DAYS = 30;

/** Drafts are not public; a status without a label hides the link. */
const LABELS: Partial<Record<TournamentStatus, string>> = {
  registration: 'Zum Turnierplaner',
  drawn: 'Spielplan & Gruppen',
  running: 'Live-Spielplan',
  finished: 'Ergebnisse',
};

/**
 * Finds the tournament of an event page in the Strapi tournament API (`GET /api/tournaments`, drafts are not
 * public): the current one as the Turnierplaner's start page picks it (`currentTournament`), else the newest one
 * that finished in the last 30 days (Vienna days). Errors only hide the link.
 */
@Injectable({ providedIn: 'root' })
export class TournamentLinkService {
  private http = inject(HttpClient);

  find(filter: TournamentFilter, day = today()): Observable<TournamentLink | null> {
    if (!filter.clubEvent && !filter.slugPrefix) return of(null);
    const params: Record<string, string> = {
      'fields[0]': 'slug',
      'fields[1]': 'name',
      'fields[2]': 'status',
      'fields[3]': 'date',
      'sort[0]': 'date:desc',
      'pagination[pageSize]': '10',
    };
    if (filter.clubEvent) params['filters[clubEvent][slug][$eq]'] = filter.clubEvent;
    if (filter.slugPrefix) params['filters[slug][$startsWith]'] = filter.slugPrefix;
    return this.http
      .get<{ data: StrapiTournament[] }>(`${environment.cmsUrl}/api/tournaments`, { params })
      .pipe(
        map((response) => {
          const tournaments = response.data;
          const resultsFrom = addDays(day, -RESULTS_DAYS);
          const recent = tournaments
            .filter(
              (entry) => entry.status === 'finished' && !!entry.date && entry.date >= resultsFrom
            )
            .sort((a, b) => b.date!.localeCompare(a.date!))[0];
          const tournament = currentTournament(tournaments, day) ?? recent;
          return tournament ? toLink(tournament) : null;
        }),
        catchError(() => of(null))
      );
  }
}

/** The tournament's page in the Turnierplaner. */
export function tournamentUrl(slug: string): string {
  return `${environment.turnierUrl}/#/${slug}`;
}

function toLink(tournament: StrapiTournament): TournamentLink | null {
  const label = LABELS[tournament.status];
  if (!label) return null;
  return {
    name: tournament.name,
    url: tournamentUrl(tournament.slug),
    label,
    live: tournament.status === 'running',
  };
}
