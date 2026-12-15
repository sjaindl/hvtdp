import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, shareReplay } from 'rxjs';

import { environment } from '@hvtdp/environment';
import { TournamentSummary } from './tournament.model';

const FIELDS = ['slug', 'name', 'sport', 'status', 'date', 'venue'];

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
