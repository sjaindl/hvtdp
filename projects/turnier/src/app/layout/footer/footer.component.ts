import { ChangeDetectionStrategy, Component } from '@angular/core';

import { SOCIAL_LINKS } from '@hvtdp/shared/navigation';
import { CLUB_URL, LEGAL_LINKS } from '../../shared/links';

/** Navy footer with the call to visit the club website (design: "TP/Footer/Mobile|Desktop"). */
@Component({
  selector: 'app-footer',
  templateUrl: './footer.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FooterComponent {
  readonly clubUrl = CLUB_URL;
  readonly links = [
    ...LEGAL_LINKS,
    ...SOCIAL_LINKS.filter((link) => link.label === 'Instagram').map(({ label, href }) => ({
      label,
      href,
    })),
  ];
  readonly year = new Date().getFullYear();
}
