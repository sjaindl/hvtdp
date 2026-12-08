import { ChangeDetectionStrategy, Component } from '@angular/core';

import { CLUB_HOST, CLUB_URL } from '../../shared/links';

/** Navy strip above the header with the link back to the club website (design: "TP/SiteBar"). */
@Component({
  selector: 'app-site-bar',
  templateUrl: './site-bar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SiteBarComponent {
  readonly clubUrl = CLUB_URL;
  readonly clubHost = CLUB_HOST;
}
