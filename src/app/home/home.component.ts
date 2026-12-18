import { Component, OnInit, inject, ChangeDetectionStrategy, computed, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterModule } from '@angular/router';
import { forkJoin, of, switchMap } from 'rxjs';
import { CalendarService } from '../services/calendar.service';
import { ChampionshipService } from '../services/championship.service';
import { CmsService } from '../services/cms.service';
import { Announcement, nextDateAnnouncement } from '../shared/announcement';
import { MatchInfo } from '../shared/match-info';
import { News } from '../shared/news';
import { CalendarUtil } from '../shared/utils/calendar.util';
import { ErrorUtil } from '../shared/utils/error.util';
import { AnnouncementBarComponent } from '../ui/announcement-bar/announcement-bar.component';
import { CalendarWidgetComponent } from '../ui/calendar-widget/calendar-widget.component';
import { EmptyStateComponent } from '../ui/empty-state/empty-state.component';
import { LastResultComponent } from '../ui/match-widgets/last-result.component';
import { NextMatchComponent } from '../ui/match-widgets/next-match.component';
import { StartingElevenCtaComponent } from '../ui/match-widgets/starting-eleven-cta.component';
import { NewsCardComponent } from '../ui/news-card/news-card.component';
import { NewsRowComponent } from '../ui/news-row/news-row.component';

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterModule,
    AnnouncementBarComponent,
    CalendarWidgetComponent,
    EmptyStateComponent,
    LastResultComponent,
    NextMatchComponent,
    NewsCardComponent,
    NewsRowComponent,
    StartingElevenCtaComponent,
  ],
})
export class HomeComponent implements OnInit {
  private championshipService = inject(ChampionshipService);
  private calendarService = inject(CalendarService);
  private cmsService = inject(CmsService);
  private titleService = inject(Title);
  private metaTagService = inject(Meta);

  readonly news = signal<News[]>([]);
  readonly newsLoaded = signal(false);
  readonly newsErrorText = signal('');
  readonly lastResult = signal<MatchInfo | null>(null);
  readonly nextMatch = signal<MatchInfo | null>(null);
  /** News id of the report of the last result. */
  readonly reportNewsId = signal<number | null>(null);
  /** The active announcement from Strapi; it replaces the next calendar date. */
  private readonly manualAnnouncement = signal('');
  private readonly nextDate = signal('');
  readonly announcement = computed(() => this.manualAnnouncement() || this.nextDate());

  ngOnInit() {
    this.loadNews();

    // A failed request or an inactive announcement leaves the bar to the next calendar date (if any).
    this.cmsService.getSingle<Announcement>('announcement').subscribe({
      next: (announcement) =>
        this.manualAnnouncement.set(announcement?.active ? (announcement.text ?? '').trim() : ''),
      error: () => this.manualAnnouncement.set(''),
    });
    // Errors and a switched-off calendar give no entries.
    this.calendarService
      .getEntries()
      .subscribe((entries) =>
        this.nextDate.set(nextDateAnnouncement(entries, CalendarUtil.startOfDay(new Date())))
      );

    // Only the matches the widgets show are requested, not all seasons.
    forkJoin({
      lastResult: this.championshipService.getLastResult(),
      nextMatch: this.championshipService.getNextMatch(),
    }).subscribe({
      next: ({ lastResult, nextMatch }) => {
        this.lastResult.set(lastResult);
        this.nextMatch.set(nextMatch);
      },
      // Without matches the hero shows only the news.
      error: () => this.nextMatch.set(null),
    });

    // The report link is optional: without one the last result shows no link.
    this.championshipService
      .getLastResult()
      .pipe(switchMap((match) => (match ? this.cmsService.getMatchReport(match.id) : of(null))))
      .subscribe({
        next: (newsId) => this.reportNewsId.set(newsId),
        error: () => this.reportNewsId.set(null),
      });

    this.titleService.setTitle('Fußballverein Stainz. HVTDP Stainz.');
    this.metaTagService.updateTag({
      name: 'description',
      content:
        'Auf der Website finden sich die aktuellen News rund um den HV TDP Stainz, den Stand in der Meisterschaft, unser Team, die Galerie, Videos und andere Highlights wie den offiziellen HV TDP Fanshop. Unter den Matchballspenden finden sich außerdem unsere Sponsoren. Auch aktuelle Umfragen und Dokumente rund um das HV TDP Vereinsleben werden zur Verfügung gestellt.',
    });
    this.metaTagService.updateTag({
      name: 'keywords',
      content: 'Fußballverein, Stainz, SC Stainz, Fußballverein Stainz, HVTDP, HVTDP Stainz',
    });
  }

  loadNews() {
    this.newsLoaded.set(false);
    this.newsErrorText.set('');
    // The home page shows the latest news and four more.
    this.cmsService.getNews(5).subscribe({
      next: (news) => {
        this.news.set(news);
        this.newsLoaded.set(true);
      },
      error: (error: unknown) => {
        this.newsLoaded.set(true);
        this.newsErrorText.set(ErrorUtil.message(error));
      },
    });
  }

  get latestNews(): News | null {
    return this.news()[0] ?? null;
  }

  get moreNews(): News[] {
    return this.news().slice(1, 5);
  }
}
