import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { environment } from '../../environments/environment';

type TournamentStatus = 'registration' | 'drawn' | 'running' | 'finished';

interface StrapiTournament {
  slug: string;
  name: string;
  status: TournamentStatus;
  date: string | null;
}

/** Link from an event page to its tournament in the Turnierplaner. */
export interface TournamentLink {
  name: string;
  url: string;
  label: string;
  live: boolean;
}

/** Which tournaments belong to a page: those linked to a club event, or (Hallenturnier) by slug prefix. */
export interface TournamentFilter {
  clubEvent?: string;
  slugPrefix?: string;
}

/** A finished tournament keeps its "Ergebnisse" link this long after its day. */
const RESULTS_DAYS = 30;

const LABELS: Record<TournamentStatus, string> = {
  registration: 'Zum Turnierplaner',
  drawn: 'Spielplan & Gruppen',
  running: 'Live-Spielplan',
  finished: 'Ergebnisse',
};

/**
 * Finds the tournament of an event page in the Strapi tournament API (`GET /api/tournaments`, drafts are not
 * public): the newest one that is not finished yet, else one that finished in the last 30 days. Errors only hide
 * the link.
 */
@Injectable({ providedIn: 'root' })
export class TournamentLinkService {
  private http = inject(HttpClient);

  find(filter: TournamentFilter, now = new Date()): Observable<TournamentLink | null> {
    const params: Record<string, string> = {
      'fields[0]': 'slug',
      'fields[1]': 'name',
      'fields[2]': 'status',
      'fields[3]': 'date',
      'sort[0]': 'date:desc',
      'pagination[pageSize]': '5',
    };
    if (filter.clubEvent) params['filters[clubEvent][slug][$eq]'] = filter.clubEvent;
    if (filter.slugPrefix) params['filters[slug][$startsWith]'] = filter.slugPrefix;
    return this.http
      .get<{ data: StrapiTournament[] }>(`${environment.cmsUrl}/api/tournaments`, { params })
      .pipe(
        map((response) => {
          const tournaments = response.data;
          const open = tournaments.find((tournament) => tournament.status !== 'finished');
          const recent = tournaments.find(
            (tournament) =>
              tournament.status === 'finished' &&
              !!tournament.date &&
              now.getTime() - new Date(tournament.date).getTime() < RESULTS_DAYS * 86_400_000
          );
          const tournament = open ?? recent;
          return tournament ? toLink(tournament) : null;
        }),
        catchError(() => of(null))
      );
  }
}

function toLink(tournament: StrapiTournament): TournamentLink {
  return {
    name: tournament.name,
    url: `${environment.turnierUrl}/#/${tournament.slug}`,
    label: LABELS[tournament.status] ?? LABELS.registration,
    live: tournament.status === 'running',
  };
}
