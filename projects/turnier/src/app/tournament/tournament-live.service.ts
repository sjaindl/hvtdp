import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '@hvtdp/environment';
import { TournamentSnapshot } from './tournament.model';
import { TournamentView } from './tournament-view';

export type LoadState = 'idle' | 'loading' | 'ready' | 'not-found' | 'error';
/** How updates arrive: pushed via SSE, polled (SSE unavailable or broken) or not at all (finished). */
export type Connection = 'push' | 'polling' | 'off';

export const POLL_INTERVAL_MS = 30 * 1000;
const CLOCK_INTERVAL_MS = 10 * 1000;

/**
 * Live data of the open tournament: loads the snapshot (`GET /api/tournaments/:slug/live`) into a signal and
 * keeps it current. The server announces changes on `/stream` (Server-Sent Events) with the new version; the
 * snapshot is then loaded again. When the stream fails it polls every 30 s until the stream works again, and it
 * loads again whenever the page becomes visible (phones drop streams in the background). A finished tournament
 * gets no stream. `TournamentShellComponent` opens the tournament of the route and closes it when it is left.
 */
@Injectable({ providedIn: 'root' })
export class TournamentLiveService {
  private http = inject(HttpClient);
  private document = inject(DOCUMENT);

  readonly slug = signal<string | null>(null);
  readonly snapshot = signal<TournamentSnapshot | null>(null);
  readonly state = signal<LoadState>('idle');
  readonly connection = signal<Connection>('off');
  /** Current time for match clocks, ticks every 10 s while a tournament is open. */
  readonly now = signal(Date.now());
  readonly view = computed(() => {
    const snapshot = this.snapshot();
    return snapshot ? new TournamentView(snapshot) : null;
  });

  private source: EventSource | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private clockTimer: ReturnType<typeof setInterval> | null = null;
  private loading: Promise<void> | null = null;
  private reloadAfterLoad = false;
  private announced: number | null = null;
  private readonly onVisibility = () => {
    if (this.document.visibilityState === 'visible' && this.slug()) {
      this.now.set(Date.now());
      void this.load();
      if (!this.source && this.connection() !== 'off') this.connect();
    }
  };

  open(slug: string) {
    if (slug === this.slug()) return;
    this.close();
    this.slug.set(slug);
    this.state.set('loading');
    this.document.addEventListener('visibilitychange', this.onVisibility);
    this.clockTimer = setInterval(() => this.now.set(Date.now()), CLOCK_INTERVAL_MS);
    void this.load();
  }

  close() {
    this.disconnect();
    if (this.clockTimer) clearInterval(this.clockTimer);
    this.clockTimer = null;
    this.document.removeEventListener('visibilitychange', this.onVisibility);
    this.slug.set(null);
    this.snapshot.set(null);
    this.state.set('idle');
    this.loading = null;
    this.reloadAfterLoad = false;
    this.announced = null;
  }

  /** Loads the snapshot; a request while one is running loads once more afterwards (it may have missed a change). */
  load(): Promise<void> {
    if (this.loading) {
      this.reloadAfterLoad = true;
      return this.loading;
    }
    const slug = this.slug();
    if (!slug) return Promise.resolve();
    const loading: Promise<void> = this.fetch(slug).finally(() => {
      // A load of a tournament that was left meanwhile must not touch the next one's state.
      if (this.loading !== loading) return;
      this.loading = null;
      const missed = this.announced !== null && this.announced !== this.snapshot()?.version;
      this.announced = null;
      if (this.reloadAfterLoad || missed) {
        this.reloadAfterLoad = false;
        void this.load();
      }
    });
    this.loading = loading;
    return loading;
  }

  /** A version announced by the stream: loads it, or — while a load runs — afterwards if that load missed it. */
  private onAnnounced(version: number) {
    if (version === this.snapshot()?.version) return;
    if (this.loading) this.announced = version;
    else void this.load();
  }

  private async fetch(slug: string) {
    try {
      const snapshot = await firstValueFrom(
        this.http.get<TournamentSnapshot>(
          `${environment.cmsUrl}/api/tournaments/${encodeURIComponent(slug)}/live`
        )
      );
      if (this.slug() !== slug) return;
      this.snapshot.set(snapshot);
      this.state.set('ready');
      // The first load (also after failed ones) opens the stream; a finished tournament needs none.
      if (this.finished()) this.disconnect();
      else if (!this.source) this.connect();
    } catch (error) {
      if (this.slug() !== slug) return;
      if (error instanceof HttpErrorResponse && error.status === 404) {
        this.snapshot.set(null);
        this.state.set('not-found');
        this.disconnect();
      } else if (!this.snapshot()) {
        // Without data the page shows the error and polls until the server answers again. With data on
        // screen a failed refresh keeps the last state; the next update or poll tries again.
        this.state.set('error');
        this.startPolling();
      }
    }
  }

  private finished() {
    return this.snapshot()?.tournament.status === 'finished';
  }

  private connect() {
    const slug = this.slug();
    if (!slug) return;
    if (typeof EventSource === 'undefined') {
      this.startPolling();
      return;
    }
    const source = new EventSource(
      `${environment.cmsUrl}/api/tournaments/${encodeURIComponent(slug)}/stream`
    );
    this.source = source;
    this.connection.set('push');
    source.addEventListener('open', () => {
      this.stopPolling();
      this.connection.set('push');
    });
    source.addEventListener('update', (event) => {
      this.onAnnounced(Number(JSON.parse((event as MessageEvent<string>).data)?.version));
    });
    // EventSource reconnects by itself (retry: 5 s); until then — or for good, when it gave up — poll.
    source.addEventListener('error', () => {
      if (source.readyState === EventSource.CLOSED) this.source = null;
      this.startPolling();
    });
  }

  private disconnect() {
    this.source?.close();
    this.source = null;
    this.stopPolling();
    this.connection.set('off');
  }

  private startPolling() {
    this.connection.set('polling');
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => {
      if (this.document.visibilityState !== 'hidden') void this.load();
    }, POLL_INTERVAL_MS);
  }

  private stopPolling() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
  }
}
