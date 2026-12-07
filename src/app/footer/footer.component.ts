import { Component, OnInit, inject, ChangeDetectionStrategy, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { StatisticsService } from '../services/statistics.service';
import { CLUB_NAV, PARTNERS, SOCIAL_LINKS } from '../shared/navigation';
import { CookieConsentService } from '../ui/cookie-banner/cookie-consent.service';

@Component({
  selector: 'app-footer',
  templateUrl: './footer.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterModule],
})
export class FooterComponent implements OnInit {
  private statisticsService = inject(StatisticsService);
  readonly cookieConsent = inject(CookieConsentService);

  readonly socialLinks = SOCIAL_LINKS;
  readonly partners = PARTNERS;
  readonly clubLinks = CLUB_NAV.filter(
    (item) => item.external || ['/about', '/membership', '/fanshop', '/contact'].includes(item.path)
  );

  /** Website visits since 23.07.2018, with thousands separators (41.125). */
  readonly visits = signal<string | null>(null);
  currentYear = new Date().getFullYear();

  ngOnInit() {
    // The PHP endpoint answers plain-text errors when the DB fails: keep the card hidden then.
    this.statisticsService.getVisitorCount().subscribe({
      next: (count) => this.visits.set(FooterComponent.formatVisits(count)),
      error: () => this.visits.set(null),
    });
  }

  static formatVisits(count: string | number | null): string | null {
    const value = Number(count);
    return count !== null && count !== '' && Number.isFinite(value) && value > 0
      ? value.toLocaleString('de-DE') // de-AT groups with a space (41 125)
      : null;
  }
}
