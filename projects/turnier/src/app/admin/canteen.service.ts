import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';

import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { SnapshotLoader } from '../tournament/snapshot-loader';
import { AdminApiService } from './admin-api.service';
import { CanteenSnapshot } from './admin.model';

/**
 * The Kantinenwertung open on the Kantine page (`/admin/kantine/:id`, roles Kantine and Turnier-Admin): drinks,
 * teams, the table and the latest bookings, reloaded after every change made here and, once the tournament is
 * public, when its live stream announces a booking from another device.
 */
@Injectable({ providedIn: 'root' })
export class CanteenService {
  private api = inject(AdminApiService);
  private toast = inject(ToastService);

  private loader = new SnapshotLoader<CanteenSnapshot>({
    document: inject(DOCUMENT),
    fetch: (id) => this.api.canteen(id),
    streamSlug: ({ tournament }) => (tournament.status === 'draft' ? null : tournament.slug),
  });

  readonly id = this.loader.key.asReadonly();
  readonly snapshot = this.loader.snapshot;
  readonly state = this.loader.state.asReadonly();
  readonly busy = signal(false);
  readonly currency = computed(() => this.snapshot()?.tournament.currency ?? 'EUR');

  open(id: string) {
    this.loader.open(id);
  }

  close() {
    this.loader.close();
  }

  /** Runs a change and loads the Kantine again; errors are shown as a toast. Returns false when it failed. */
  async run(action: () => Promise<unknown>, success?: string): Promise<boolean> {
    this.busy.set(true);
    try {
      await action();
      if (success) this.toast.show(success);
      return true;
    } catch (error) {
      this.toast.showError('Das hat nicht geklappt.', error);
      return false;
    } finally {
      await this.loader.load();
      this.busy.set(false);
    }
  }
}
