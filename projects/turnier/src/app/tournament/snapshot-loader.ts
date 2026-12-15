import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';

import { environment } from '@hvtdp/environment';

export type LoadState = 'idle' | 'loading' | 'ready' | 'not-found' | 'error';
/** How updates arrive: pushed via SSE, polled (SSE unavailable or broken) or not at all. */
export type Connection = 'push' | 'polling' | 'off';

export const POLL_INTERVAL_MS = 30 * 1000;

export interface SnapshotLoaderOptions<T> {
  document: Document;
  /** Loads the snapshot of a key (slug or documentId). */
  fetch: (key: string) => Promise<T>;
  /** Slug of the tournament's public stream, null when it has none (draft, finished). */
  streamSlug: (snapshot: T) => string | null;
  /** The key no longer exists (404). */
  notFound?: (key: string) => void;
  /** The page became visible again while a key is open. */
  visible?: () => void;
}

/**
 * Loads a tournament snapshot into a signal and keeps it current: the server announces changes on the
 * tournament's `/stream` (Server-Sent Events) with the new version, the snapshot is then loaded again. When the
 * stream fails it polls every 30 s until the stream works again, and it loads again whenever the page becomes
 * visible (phones drop streams in the background). Shared by the public live view and the admin.
 */
export class SnapshotLoader<T extends { version: number }> {
  readonly key = signal<string | null>(null);
  readonly snapshot = signal<T | null>(null);
  readonly state = signal<LoadState>('idle');
  readonly connection = signal<Connection>('off');

  private source: EventSource | null = null;
  private sourceSlug: string | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private loading: Promise<void> | null = null;
  /** The load that follows the running one (requested while it ran). */
  private queued: Promise<void> | null = null;
  private announced: number | null = null;
  private readonly onVisibility = () => {
    if (this.options.document.visibilityState !== 'visible' || !this.key()) return;
    this.options.visible?.();
    void this.load();
  };

  constructor(private options: SnapshotLoaderOptions<T>) {}

  open(key: string) {
    if (key === this.key()) return;
    this.close();
    this.key.set(key);
    this.state.set('loading');
    this.options.document.addEventListener('visibilitychange', this.onVisibility);
    void this.load();
  }

  close() {
    this.disconnect();
    this.options.document.removeEventListener('visibilitychange', this.onVisibility);
    this.key.set(null);
    this.snapshot.set(null);
    this.state.set('idle');
    this.loading = null;
    this.queued = null;
    this.announced = null;
  }

  /**
   * Loads the snapshot. A request while a load runs loads once more afterwards — the running load may have
   * started before the change it is asked for — and resolves only once that fresh load is done.
   */
  load(): Promise<void> {
    if (this.loading) {
      if (!this.queued) {
        const queued: Promise<void> = this.loading.then(() => {
          // Not when the key was closed meanwhile.
          if (this.queued !== queued) return;
          this.queued = null;
          return this.load();
        });
        this.queued = queued;
      }
      return this.queued;
    }
    const key = this.key();
    if (!key) return Promise.resolve();
    const loading: Promise<void> = this.fetch(key).finally(() => {
      // A load of a key that was closed meanwhile must not touch the next one's state.
      if (this.loading !== loading) return;
      this.loading = null;
      const missed = this.announced !== null && this.announced !== this.snapshot()?.version;
      this.announced = null;
      if (missed && !this.queued) void this.load();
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

  private async fetch(key: string) {
    try {
      const snapshot = await this.options.fetch(key);
      if (this.key() !== key) return;
      this.snapshot.set(snapshot);
      this.state.set('ready');
      // The first load (also after failed ones or a stream that gave up) opens the stream.
      const slug = this.options.streamSlug(snapshot);
      if (!slug) this.disconnect();
      else if (!this.source || this.sourceSlug !== slug) this.connect(slug);
    } catch (error) {
      if (this.key() !== key) return;
      if (error instanceof HttpErrorResponse && error.status === 404) {
        this.snapshot.set(null);
        this.state.set('not-found');
        this.disconnect();
        this.options.notFound?.(key);
      } else if (!this.snapshot()) {
        // Without data the page shows the error and polls until the server answers again. With data on
        // screen a failed refresh keeps the last state; the next update or poll tries again.
        this.state.set('error');
        this.startPolling();
      }
    }
  }

  private connect(slug: string) {
    this.disconnect();
    if (typeof EventSource === 'undefined') {
      this.startPolling();
      return;
    }
    const source = new EventSource(
      `${environment.cmsUrl}/api/tournaments/${encodeURIComponent(slug)}/stream`
    );
    this.source = source;
    this.sourceSlug = slug;
    this.connection.set('push');
    source.addEventListener('open', () => {
      this.stopPolling();
      this.connection.set('push');
    });
    source.addEventListener('update', (event) => {
      this.onAnnounced(Number(JSON.parse((event as MessageEvent<string>).data)?.version));
    });
    // EventSource reconnects by itself (retry: 5 s); until then — or, when it gave up, until a poll's load
    // opens a new one — poll.
    source.addEventListener('error', () => {
      if (source.readyState === EventSource.CLOSED && this.source === source) this.source = null;
      this.startPolling();
    });
  }

  private disconnect() {
    this.source?.close();
    this.source = null;
    this.sourceSlug = null;
    this.stopPolling();
    this.connection.set('off');
  }

  private startPolling() {
    this.connection.set('polling');
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => {
      if (this.options.document.visibilityState !== 'hidden') void this.load();
    }, POLL_INTERVAL_MS);
  }

  private stopPolling() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
  }
}
