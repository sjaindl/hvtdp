import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';

import { MatchUtil } from '@hvtdp/shared/utils/match.util';
import { ScrollLockService } from '@hvtdp/ui/scroll-lock/scroll-lock.service';
import { AdminTournamentService } from '../admin-tournament.service';
import { AdminAuthService } from '../auth/admin-auth.service';

/** Pages of the open tournament, in the order of the sidebar. */
export const ADMIN_NAV = [
  { path: 'einstellungen', label: 'Einstellungen', icon: 'tune' },
  { path: 'teams', label: 'Teams & Spieler', icon: 'groups' },
  { path: 'auslosung', label: 'Auslosung', icon: 'casino' },
  { path: 'spielplan', label: 'Spielplan', icon: 'calendar_month' },
  { path: 'live', label: 'Live-Erfassung', icon: 'sports' },
  { path: 'ergebnisse', label: 'Tabelle & Stats', icon: 'bar_chart' },
] as const;

/**
 * Layout of the admin (design: "Turnierplaner Admin / …"): navy sidebar with the tournament switcher, the pages
 * of the active tournament and the logged-in admin; below 1024 px a top bar whose menu opens the same sidebar.
 */
@Component({
  selector: 'app-admin-shell',
  templateUrl: './admin-shell.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgTemplateOutlet],
  host: { '(document:keydown.escape)': 'menuOpen.set(false)' },
})
export class AdminShellComponent {
  readonly auth = inject(AdminAuthService);
  readonly store = inject(AdminTournamentService);
  private router = inject(Router);
  private scrollLock = inject(ScrollLockService);

  readonly nav = ADMIN_NAV;
  readonly menuOpen = signal(false);
  /** The live entry of a match brings its own top bar on phones (more room at the pitch). */
  readonly immersive = signal(false);
  /** The open tournament, else the last one: the sidebar always links to a tournament when there is one. */
  readonly activeId = computed(() => this.store.id() ?? this.store.lastId());
  readonly activeName = computed(() => {
    const id = this.activeId();
    return (
      this.store.tournament()?.name ??
      this.store.overview()?.find((entry) => entry.documentId === id)?.name ??
      null
    );
  });
  readonly initials = computed(() => MatchUtil.initials(this.auth.user()?.username ?? ''));

  /** The open tournament has a Kantinenwertung (sidebar item "Kantine" for the Turnierleitung). */
  readonly canteen = computed(() => {
    const id = this.activeId();
    return (
      this.store.tournament()?.canteen ??
      this.store.overview()?.find((entry) => entry.documentId === id)?.canteen ??
      false
    );
  });

  constructor() {
    // Kantine accounts may not read the tournament list; their pages load their own.
    if (this.auth.isAdmin()) void this.store.loadOverview();
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe(() => {
        this.menuOpen.set(false);
        this.immersive.set(/^\/admin\/[^/]+\/live\/[^/?]+/.test(this.router.url));
      });
    effect(() => {
      if (this.menuOpen()) this.scrollLock.lock(this);
      else this.scrollLock.unlock(this);
    });
    inject(DestroyRef).onDestroy(() => {
      this.scrollLock.unlock(this);
      this.store.close();
    });
  }

  switchTo(id: string) {
    if (!id) return;
    if (this.router.url.startsWith('/admin/kantine')) {
      // Its Kantine page if it has one, else the settings.
      const canteen = this.store.overview()?.find((entry) => entry.documentId === id)?.canteen;
      void this.router.navigate(canteen ? ['/admin/kantine', id] : ['/admin', id, 'einstellungen']);
      return;
    }
    // Stay on the same page of the other tournament ("…/teams" → other id + "/teams").
    const page = this.router.url.split('?')[0].split('/')[3] ?? 'einstellungen';
    void this.router.navigate(['/admin', id, page]);
  }

  logout() {
    this.auth.logout();
    this.store.close();
    void this.router.navigate(['/admin/login']);
  }
}
