import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterModule } from '@angular/router';
import { StatisticsService } from '../services/statistics.service';
import { CLUB_NAV, PARTNERS, SOCIAL_LINKS } from '../shared/navigation';
import { CookieConsentService } from '../ui/cookie-banner/cookie-consent.service';

@Component({
  selector: 'app-footer',
  templateUrl: './footer.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterModule],
})
export class FooterComponent implements OnInit {
  private statisticsService = inject(StatisticsService);
  readonly cookieConsent = inject(CookieConsentService);

  readonly socialLinks = SOCIAL_LINKS;
  readonly partners = PARTNERS;
  readonly clubLinks = CLUB_NAV.filter((item) =>
    ['/about', '/membership', '/fanshop', '/contact'].includes(item.path)
  );

  /** Website visits since 23.07.2018, with thousands separators (41.125). */
  visits: string | null = null;
  currentYear = new Date().getFullYear();

  ngOnInit() {
    this.statisticsService.getVisitorCount().subscribe((count) => {
      this.visits = FooterComponent.formatVisits(count);
    });
  }

  static formatVisits(count: string | number | null): string | null {
    const value = Number(count);
    return count !== null && count !== '' && Number.isFinite(value)
      ? value.toLocaleString('de-DE') // de-AT groups with a space (41 125)
      : null;
  }
}
