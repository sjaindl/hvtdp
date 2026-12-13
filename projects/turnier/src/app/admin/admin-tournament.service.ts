import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';

import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { SnapshotLoader } from '../tournament/snapshot-loader';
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

  /** Changes from other devices arrive via the public stream, which exists once the tournament is not a draft. */
  private loader = new SnapshotLoader<AdminSnapshot>({
    document: inject(DOCUMENT),
    fetch: (id) => this.api.snapshot(id),
    streamSlug: ({ tournament }) => (tournament.status === 'draft' ? null : tournament.slug),
    notFound: (id) => this.forget(id),
  });

  /** All tournaments (list page and the sidebar's switcher). */
  readonly overview = signal<TournamentOverview[] | null>(null);
  readonly overviewError = signal(false);
  readonly id = this.loader.key.asReadonly();
  readonly lastId = signal<string | null>(storedActive());
  readonly snapshot = this.loader.snapshot;
  readonly state = this.loader.state.asReadonly();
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
    this.lastId.set(id);
    try {
      localStorage.setItem(ACTIVE_KEY, id);
    } catch {
      // Only the sidebar's memory of the last tournament.
    }
    this.loader.open(id);
  }

  close() {
    this.loader.close();
    this.saveState.set('idle');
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
    return this.loader.load();
  }

  /**
   * Runs a change and reloads the snapshot; `busy` lasts until a snapshot loaded after the change is there (not
   * one that was already loading), so no second tap computes from the old one. Errors are shown as a toast with
   * the server's message (e.g. "Es sind noch nicht alle Lose gezogen."); the result is undefined then.
   * `onError` may handle an error itself (e.g. mark form fields) and return the text for the toast instead.
   */
  async run<T>(
    action: () => Promise<T>,
    success?: string,
    options: { onError?: (error: unknown) => string | null } = {}
  ): Promise<T | undefined> {
    this.busy.set(true);
    this.saveState.set('saving');
    try {
      const result = await action();
      this.saveState.set('saved');
      if (success) this.toast.show(success);
      return result;
    } catch (error) {
      this.saveState.set('error');
      this.toast.showError('Das hat nicht geklappt.', options.onError?.(error) ?? error);
      return undefined;
    } finally {
      await this.load();
      this.busy.set(false);
    }
  }
}
