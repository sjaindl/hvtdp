import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { PageIntroComponent } from '@hvtdp/ui/page-intro/page-intro.component';
import { SlidingIndicatorDirective } from '@hvtdp/ui/sliding-indicator/sliding-indicator.directive';
import { QrCardComponent } from '../../ui/qr-card/qr-card.component';
import { TournamentHeroComponent } from '../hero/tournament-hero.component';
import { TournamentLiveService } from '../tournament-live.service';
import { TABS, visibleTabs } from '../tournament-view';

/**
 * Frame of a tournament (`/:slug/…`): opens its live data, shows the hero (overview) or the page header with
 * the QR code (other tabs), the tab chips on phones (the header has the tabs from lg on) and the tab page.
 */
@Component({
  selector: 'app-tournament-shell',
  templateUrl: './tournament-shell.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    RouterLink,
    PageIntroComponent,
    EmptyStateComponent,
    SlidingIndicatorDirective,
    QrCardComponent,
    TournamentHeroComponent,
  ],
})
export class TournamentShellComponent {
  readonly live = inject(TournamentLiveService);
  private route = inject(ActivatedRoute);
  private title = inject(Title);

  readonly slug = input.required<string>();

  private readonly tabPath = toSignal(
    inject(Router).events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.childPath())
    ),
    { initialValue: this.childPath() }
  );
  readonly tab = computed(() => TABS.find((tab) => tab.path === this.tabPath()) ?? TABS[0]);
  readonly tabs = computed(() => {
    const snapshot = this.live.snapshot();
    return snapshot ? visibleTabs(snapshot) : [];
  });

  constructor() {
    effect(() => {
      const slug = this.slug();
      untracked(() => this.live.open(slug));
    });
    inject(DestroyRef).onDestroy(() => this.live.close());
    effect(() => {
      const name = this.live.snapshot()?.tournament.name;
      const tab = this.tab();
      this.title.setTitle(
        [tab.path ? tab.title : null, name, 'Turnierplaner'].filter(Boolean).join(' · ')
      );
    });
  }

  private childPath(): string {
    return this.route.firstChild?.snapshot?.routeConfig?.path ?? '';
  }
}
