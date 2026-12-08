import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { SlidingIndicatorDirective } from '@hvtdp/ui/sliding-indicator/sliding-indicator.directive';
import { ThemeService } from '@hvtdp/ui/theme/theme.service';
import { CLUB_URL } from '../../shared/links';
import { TournamentLiveService } from '../../tournament/tournament-live.service';
import { visibleTabs } from '../../tournament/tournament-view';
import { ShareService } from '../../ui/share-sheet/share.service';

/**
 * Sticky header (design: "TP/Header/Mobile|Desktop"): brand, the tabs of the open tournament (from lg on; phones
 * have the tab chips below the hero), share button, theme toggle and the button to the club website.
 */
@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, SlidingIndicatorDirective],
  // Sticky on the host: inside the host (only as tall as the header) the header itself could never stick.
  host: { class: 'sticky top-0 z-40 block' },
})
export class HeaderComponent {
  readonly themeService = inject(ThemeService);
  readonly share = inject(ShareService);
  private live = inject(TournamentLiveService);
  readonly clubUrl = CLUB_URL;

  readonly nav = computed(() => {
    const snapshot = this.live.snapshot();
    const slug = this.live.slug();
    if (!snapshot || !slug) return [];
    return visibleTabs(snapshot).map((tab) => ({
      ...tab,
      link: tab.path ? ['/', slug, tab.path] : ['/', slug],
    }));
  });
}
