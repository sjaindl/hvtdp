import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '@hvtdp/environment';
import { SnapshotLoader } from './snapshot-loader';
import { TournamentSnapshot } from './tournament.model';
import { TournamentView } from './tournament-view';

export { POLL_INTERVAL_MS } from './snapshot-loader';
export type { Connection, LoadState } from './snapshot-loader';

const CLOCK_INTERVAL_MS = 10 * 1000;

/**
 * Live data of the open tournament: the snapshot of `GET /api/tournaments/:slug/live`, kept current by a
 * `SnapshotLoader` (stream, polling fallback, reload when the page becomes visible). A finished tournament gets
 * no stream. `TournamentShellComponent` opens the tournament of the route and closes it when it is left.
 */
@Injectable({ providedIn: 'root' })
export class TournamentLiveService {
  private http = inject(HttpClient);

  private loader = new SnapshotLoader<TournamentSnapshot>({
    document: inject(DOCUMENT),
    fetch: (slug) =>
      firstValueFrom(
        this.http.get<TournamentSnapshot>(
          `${environment.cmsUrl}/api/tournaments/${encodeURIComponent(slug)}/live`
        )
      ),
    streamSlug: (snapshot) =>
      snapshot.tournament.status === 'finished' ? null : snapshot.tournament.slug,
    visible: () => this.now.set(Date.now()),
  });

  readonly slug = this.loader.key.asReadonly();
  readonly snapshot = this.loader.snapshot;
  readonly state = this.loader.state.asReadonly();
  readonly connection = this.loader.connection.asReadonly();
  /** Current time for match clocks, ticks every 10 s while a tournament is open. */
  readonly now = signal(Date.now());
  readonly view = computed(() => {
    const snapshot = this.snapshot();
    return snapshot ? new TournamentView(snapshot) : null;
  });

  private clockTimer: ReturnType<typeof setInterval> | null = null;

  open(slug: string) {
    if (slug === this.slug()) return;
    this.close();
    this.clockTimer = setInterval(() => this.now.set(Date.now()), CLOCK_INTERVAL_MS);
    this.loader.open(slug);
  }

  close() {
    if (this.clockTimer) clearInterval(this.clockTimer);
    this.clockTimer = null;
    this.loader.close();
  }

  load(): Promise<void> {
    return this.loader.load();
  }
}
