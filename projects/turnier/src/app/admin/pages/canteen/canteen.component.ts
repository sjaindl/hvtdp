import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { formatMoney, formatTime } from '../../../tournament/tournament-view';
import { AdminApiService } from '../../admin-api.service';
import { CanteenBooking, CanteenDrink } from '../../admin.model';
import { AdminTournamentService } from '../../admin-tournament.service';
import { AdminAuthService } from '../../auth/admin-auth.service';
import { CanteenService } from '../../canteen.service';
import { AdminPageHeaderComponent } from '../../ui/page-header/admin-page-header.component';

/**
 * Kantinenwertung of a tournament (roles Kantine and Turnier-Admin), phone first: pick a team, tap a drink to
 * book it (times the chosen quantity), storno of recent bookings, the standings with amounts and the drinks
 * with their prices.
 */
@Component({
  selector: 'app-canteen',
  templateUrl: './canteen.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, AdminPageHeaderComponent],
})
export class CanteenComponent {
  readonly canteen = inject(CanteenService);
  readonly auth = inject(AdminAuthService);
  private api = inject(AdminApiService);
  private store = inject(AdminTournamentService);

  /** Route parameter: documentId of the tournament. */
  readonly id = input.required<string>();

  readonly snapshot = this.canteen.snapshot;
  readonly formatTime = formatTime;
  readonly quantities = [1, 2, 3, 4, 5, 6, 8, 10];

  /** Team the next booking is for; stays chosen across reloads. */
  readonly team = linkedSignal<string[], string | null>({
    source: () => this.snapshot()?.teams.map((team) => team.id) ?? [],
    computation: (ids, previous) =>
      previous?.value && ids.includes(previous.value) ? previous.value : null,
  });
  readonly quantity = signal(1);

  readonly teamNames = computed(
    () => new Map((this.snapshot()?.teams ?? []).map((team) => [team.id, team.name]))
  );
  readonly drinkNames = computed(
    () => new Map((this.snapshot()?.drinks ?? []).map((drink) => [drink.id, drink.name]))
  );
  /**
   * Drinks as edited on the page; rebuilt from every reload (also bookings from other devices), but a drink whose
   * name or price is being edited and not yet saved keeps the edit.
   */
  readonly drinkDrafts = linkedSignal<CanteenDrink[], CanteenDrink[]>({
    source: () => this.snapshot()?.drinks ?? [],
    computation: (drinks, previous) =>
      drinks.map((drink) => {
        const draft = previous?.value.find((entry) => entry.id === drink.id);
        const saved = previous?.source.find((entry) => entry.id === drink.id);
        const edited =
          draft && saved && (draft.name !== saved.name || draft.price !== saved.price);
        return edited ? { ...drink, name: draft.name, price: draft.price } : { ...drink };
      }),
  });
  readonly newDrink = signal({ name: '', price: null as number | null });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.canteen.open(id);
        // The Turnierleitung's sidebar follows to this tournament.
        if (this.auth.isAdmin()) this.store.lastId.set(id);
      });
    });
    inject(DestroyRef).onDestroy(() => this.canteen.close());
  }

  money(amount: number) {
    return formatMoney(amount, this.canteen.currency());
  }

  teamName(id: string) {
    return this.teamNames().get(id) ?? '?';
  }

  drinkName(id: string) {
    return this.drinkNames().get(id) ?? 'Getränk gelöscht';
  }

  async book(drink: CanteenDrink) {
    const team = this.team();
    if (!team) return;
    const quantity = this.quantity();
    const done = await this.canteen.run(
      () => this.api.book(this.id(), { team, drink: drink.id, quantity }),
      `${quantity} × ${drink.name} für ${this.teamName(team)}`
    );
    if (done) this.quantity.set(1);
  }

  cancel(booking: CanteenBooking) {
    const text = `${booking.quantity} × ${this.drinkName(booking.drink)} für ${this.teamName(booking.team)}`;
    if (!confirm(`Buchung stornieren? ${text}`)) return;
    void this.canteen.run(() => this.api.cancelBooking(this.id(), booking.id), 'Storniert.');
  }

  // Drinks

  saveDrink(drink: CanteenDrink) {
    const name = drink.name.trim();
    // An emptied number field is null (Number(null) would save a free drink).
    const price = drink.price as number | null;
    if (!name || price === null || !(price >= 0)) return;
    const saved = this.snapshot()?.drinks.find((entry) => entry.id === drink.id);
    if (saved && saved.name === name && saved.price === price) return;
    void this.canteen.run(() => this.api.updateDrink(drink.id, { name, price }));
  }

  addDrink() {
    const { name, price } = this.newDrink();
    if (!name.trim() || price === null || !(price >= 0)) return;
    const order = Math.max(0, ...(this.snapshot()?.drinks ?? []).map((drink) => drink.order)) + 1;
    void this.canteen
      .run(
        () => this.api.createDrink({ tournament: this.id(), name: name.trim(), price, order }),
        `${name.trim()} hinzugefügt.`
      )
      .then((done) => done && this.newDrink.set({ name: '', price: null }));
  }

  removeDrink(drink: CanteenDrink) {
    const booked = this.snapshot()?.bookings.some((booking) => booking.drink === drink.id);
    const warning = booked ? ' Seine Buchungen werden mitgelöscht.' : '';
    if (!confirm(`${drink.name} entfernen?${warning}`)) return;
    void this.canteen.run(() => this.api.deleteDrink(drink.id), `${drink.name} entfernt.`);
  }

  /**
   * Moves a drink one place up or down; the list is numbered 1, 2, 3 … again. Usually that changes only the two
   * swapped drinks; the updates run in parallel, and a list left half renumbered by a failed one is put right by
   * the next move.
   */
  moveDrink(index: number, by: -1 | 1) {
    const drinks = [...(this.snapshot()?.drinks ?? [])];
    if (!drinks[index] || !drinks[index + by]) return;
    [drinks[index], drinks[index + by]] = [drinks[index + by], drinks[index]];
    void this.canteen.run(() =>
      Promise.all(
        drinks
          .map((drink, position) => ({ drink, order: position + 1 }))
          .filter(({ drink, order }) => drink.order !== order)
          .map(({ drink, order }) => this.api.updateDrink(drink.id, { order }))
      )
    );
  }
}
