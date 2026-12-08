import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { AdminTournamentService } from '../admin-tournament.service';

/**
 * `/admin/:id/…`: opens the tournament of the route in the admin store and shows its pages once it is loaded;
 * leaving the tournament closes it (stream, reloads).
 */
@Component({
  selector: 'app-admin-scope',
  templateUrl: './admin-scope.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, EmptyStateComponent],
})
export class AdminScopeComponent {
  readonly store = inject(AdminTournamentService);
  readonly id = input.required<string>();

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.store.open(id));
    });
    inject(DestroyRef).onDestroy(() => this.store.close());
  }
}
