import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ThemeService } from '@hvtdp/ui/theme/theme.service';
import { CLUB_URL } from '../../shared/links';

/**
 * Sticky header (design: "TP/Header/Mobile|Desktop"): brand, theme toggle and the button to the club website.
 * The tournament navigation and the share button follow with the tournament pages.
 */
@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  // Sticky on the host: inside the host (only as tall as the header) the header itself could never stick.
  host: { class: 'sticky top-0 z-40 block' },
})
export class HeaderComponent {
  readonly themeService = inject(ThemeService);
  readonly clubUrl = CLUB_URL;
}
