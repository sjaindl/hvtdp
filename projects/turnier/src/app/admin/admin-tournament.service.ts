import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';

import { environment } from '@hvtdp/environment';
import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { TournamentView } from '../tournament/tournament-view';
import { AdminApiService } from './admin-api.service';
import { AdminSnapshot, TournamentOverview } from './admin.model';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const ACTIVE_KEY = 'hvtdp-turnier-active';

function storedActive() {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

/**
 * The tournament open in the admin (`/admin/:id/…`): its admin snapshot, reloaded after every change made here
 * (`run`) and — once the tournament is public — whenever its live stream announces a change from another device.
 * `saveState` drives the "gespeichert" indicator of the live entry. The last opened tournament is remembered
 * for the sidebar links.
 */
@Injectable({ providedIn: 'root' })
export class AdminTournamentService {
  private api = inject(AdminApiService);
  private toast = inject(ToastService);
  private document = inject(DOCUMENT);

  /** All tournaments (list page and the sidebar's switcher). */
  readonly overview = signal<TournamentOverview[] | null>(null);
  readonly overviewError = signal(false);
  readonly id = signal<string | null>(null);
  readonly lastId = signal<string | null>(storedActive());
  readonly snapshot = signal<AdminSnapshot | null>(null);
  readonly state = signal<'idle' | 'loading' | 'ready' | 'not-found' | 'error'>('idle');
  readonly saveState = signal<SaveState>('idle');
  readonly busy = signal(false);
  readonly view = computed(() => {
    const snapshot = this.snapshot();
    return snapshot ? new TournamentView(snapshot) : null;
  });
  readonly tournament = computed(() => this.snapshot()?.tournament ?? null);
  /** Groups and matches exist: the format and the teams' groups are fixed until the draw is reset. */
  readonly drawn = computed(() => (this.snapshot()?.matches.length ?? 0) > 0);
  readonly started = computed(
    () => this.snapshot()?.matches.some((match) => match.status !== 'scheduled') ?? false
  );

  private source: EventSource | null = null;
  private sourceSlug: string | null = null;
  private loading: Promise<void> | null = null;
  private reloadAfterLoad = false;
  private announced: number | null = null;
  private readonly onVisibility = () => {
    if (this.document.visibilityState === 'visible' && this.id()) void this.load();
  };

  async loadOverview() {
    try {
      this.overview.set(await this.api.overview());
      this.overviewError.set(false);
    } catch {
      this.overviewError.set(true);
    }
  }

  open(id: string) {
    if (id === this.id()) return;
    this.close();
    this.id.set(id);
    this.lastId.set(id);
    try {
      localStorage.setItem(ACTIVE_KEY, id);
    } catch {
      // Only the sidebar's memory of the last tournament.
    }
    this.state.set('loading');
    this.document.addEventListener('visibilitychange', this.onVisibility);
    void this.load();
  }

  close() {
    this.disconnect();
    this.document.removeEventListener('visibilitychange', this.onVisibility);
    this.id.set(null);
    this.snapshot.set(null);
    this.state.set('idle');
    this.saveState.set('idle');
    this.loading = null;
    this.reloadAfterLoad = false;
    this.announced = null;
  }

  /** Forgets the remembered tournament (after deleting it). */
  forget(id: string) {
    if (this.lastId() !== id) return;
    this.lastId.set(null);
    try {
      localStorage.removeItem(ACTIVE_KEY);
    } catch {
      // See open().
    }
  }

  load(): Promise<void> {
    if (this.loading) {
      this.reloadAfterLoad = true;
      return this.loading;
    }
    const id = this.id();
    if (!id) return Promise.resolve();
    const loading: Promise<void> = this.fetch(id).finally(() => {
      // A load of a tournament that was closed meanwhile must not touch the next one's state.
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

  /**
   * A version announced by the stream: loads it, or — while a load runs — loads again afterwards only if that
   * load did not already bring it (the announcement of a change made here usually arrives during `run`'s load).
   */
  private onAnnounced(version: number) {
    if (version === this.snapshot()?.version) return;
    if (this.loading) this.announced = version;
    else void this.load();
  }

  /**
   * Runs a change and reloads the snapshot; `busy` lasts until the new snapshot is there, so no second tap
   * computes from the old one. Errors are shown as a toast with the server's message (e.g. "Es sind noch
   * nicht alle Lose gezogen."); the result is undefined then.
   */
  async run<T>(action: () => Promise<T>, success?: string): Promise<T | undefined> {
    this.busy.set(true);
    this.saveState.set('saving');
    try {
      const result = await action();
      this.saveState.set('saved');
      if (success) this.toast.show(success);
      return result;
    } catch (error) {
      this.saveState.set('error');
      this.toast.showError('Das hat nicht geklappt.', error);
      return undefined;
    } finally {
      await this.load();
      this.busy.set(false);
    }
  }

  private async fetch(id: string) {
    try {
      const snapshot = await this.api.snapshot(id);
      if (this.id() !== id) return;
      this.snapshot.set(snapshot);
      this.state.set('ready');
      this.connect(snapshot);
    } catch (error) {
      if (this.id() !== id) return;
      if (error instanceof HttpErrorResponse && error.status === 404) {
        this.snapshot.set(null);
        this.state.set('not-found');
        this.forget(id);
      } else if (!this.snapshot()) {
        this.state.set('error');
      }
    }
  }

  /** Changes from other devices arrive via the public stream, which exists once the tournament is not a draft. */
  private connect(snapshot: AdminSnapshot) {
    const { slug, status } = snapshot.tournament;
    if (this.source && this.sourceSlug !== slug) this.disconnect();
    if (this.source || status === 'draft' || typeof EventSource === 'undefined') return;
    const source = new EventSource(
      `${environment.cmsUrl}/api/tournaments/${encodeURIComponent(slug)}/stream`
    );
    source.addEventListener('update', (event) => {
      this.onAnnounced(Number(JSON.parse((event as MessageEvent<string>).data)?.version));
    });
    this.source = source;
    this.sourceSlug = slug;
  }

  private disconnect() {
    this.source?.close();
    this.source = null;
    this.sourceSlug = null;
  }
}
