import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, shareReplay } from 'rxjs';

import { environment } from '@hvtdp/environment';
import { TournamentSummary } from './tournament.model';

const FIELDS = ['slug', 'name', 'sport', 'status', 'date', 'venue'];

/** Today in Vienna as "2027-01-16". */
export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna' }).format(new Date());

/**
 * The tournament the start page opens: the running one, else the next one that is not finished yet, else none
 * (the start page then shows the list).
 */
export function currentTournament(
  list: TournamentSummary[],
  day = today()
): TournamentSummary | null {
  const running = list.find((entry) => entry.status === 'running');
  if (running) return running;
  const open = list
    .filter((entry) => entry.status !== 'finished' && (!entry.date || entry.date >= day))
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));
  return open[0] ?? null;
}

/** Public list of the tournaments (newest first; drafts are hidden by Strapi). */
@Injectable({ providedIn: 'root' })
export class TournamentListService {
  private http = inject(HttpClient);

  readonly tournaments$: Observable<TournamentSummary[]> = this.http
    .get<{ data: TournamentSummary[] }>(`${environment.cmsUrl}/api/tournaments`, {
      params: {
        ...Object.fromEntries(FIELDS.map((field, index) => [`fields[${index}]`, field])),
        'sort[0]': 'date:desc',
        'pagination[pageSize]': '100',
      },
    })
    .pipe(
      map((response) => response.data),
      shareReplay({ bufferSize: 1, refCount: false })
    );
}
