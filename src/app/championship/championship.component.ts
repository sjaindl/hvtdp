import {
  Component,
  OnDestroy,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  computed,
  signal,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { EMPTY, Subject, Subscription, catchError, combineLatest, forkJoin, switchMap } from 'rxjs';
import { ChampionshipService } from '../services/championship.service';
import { CmsService } from '../services/cms.service';
import { MatchGoal, MatchInfo } from '../shared/match-info';
import { Scorer } from '../shared/scorer';
import { Season } from '../shared/season';
import { formatSeason } from '../shared/seasons';
import { Standing } from '../shared/standing';
import { ErrorUtil } from '../shared/utils/error.util';
import { MatchOutcome, MatchUtil } from '../shared/utils/match.util';
import { ContentSwapDirective } from '../ui/content-swap/content-swap.directive';
import { EmptyStateComponent } from '../ui/empty-state/empty-state.component';
import { NextMatchComponent } from '../ui/match-widgets/next-match.component';
import { PageIntroComponent } from '../ui/page-intro/page-intro.component';
import { SlidingIndicatorDirective } from '../ui/sliding-indicator/sliding-indicator.directive';
import { TeamLogoComponent } from '../ui/team-logo/team-logo.component';

@Component({
  selector: 'app-championship',
  templateUrl: './championship.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterModule,
    EmptyStateComponent,
    NextMatchComponent,
    PageIntroComponent,
    SlidingIndicatorDirective,
    ContentSwapDirective,
    TeamLogoComponent,
  ],
})
export class ChampionshipComponent implements OnInit, OnDestroy {
  private championshipService = inject(ChampionshipService);
  private cmsService = inject(CmsService);
  private route = inject(ActivatedRoute);
  private titleService = inject(Title);
  private metaTagService = inject(Meta);

  readonly formatSeason = formatSeason;
  readonly goalsLabel = (goals: MatchGoal[]) => MatchUtil.goalsLabel(goals);

  /** Seasons from Strapi, newest first (season chips). */
  readonly seasons = signal<Season[]>([]);
  readonly season = signal('');
  /** League and notes of the season shown. */
  readonly seasonInfo = computed(
    () => this.seasons().find((season) => season.key === this.season()) ?? null
  );
  readonly standings = signal<Standing[]>([]);
  readonly scorers = signal<Scorer[]>([]);
  readonly results = signal<MatchInfo[]>([]);
  readonly nextMatch = signal<MatchInfo | null>(null);
  readonly loaded = signal(false);
  readonly failed = signal(false);
  readonly loading = signal(false);
  /** Season of the content on screen; changing it plays the content entrance animation. */
  readonly contentKey = signal('');
  readonly errorText = signal('');

  /** Match id → news id of its report (newest report wins). */
  private readonly reports = signal(new Map<number, number>());
  /** Each request cancels the previous one, so a slow earlier season never replaces the one shown. */
  private loads = new Subject<string>();
  private sub?: Subscription;
  private loadSub?: Subscription;

  ngOnInit() {
    // Report links are optional: without news the results just show no link.
    this.cmsService.getNews().subscribe({
      next: (news) => {
        const reports = new Map<number, number>();
        for (const item of news) {
          if (item.matchId !== null && !reports.has(item.matchId)) {
            reports.set(item.matchId, item.newsId);
          }
        }
        this.reports.set(reports);
      },
      error: () => this.reports.set(new Map()),
    });

    this.loadSub = this.loads
      .pipe(
        switchMap((season) =>
          forkJoin({
            standings: this.championshipService.getStandings(season),
            scorers: this.championshipService.getScorers(season),
            matches: this.championshipService.getMatches(season),
          }).pipe(
            catchError((error: unknown) => {
              this.showError(error);
              return EMPTY;
            })
          )
        )
      )
      .subscribe(({ standings, scorers, matches }) => {
        this.standings.set(standings);
        this.scorers.set(scorers);
        this.results.set(
          MatchUtil.sortNewestFirst(matches.filter((match) => MatchUtil.hasScore(match)))
        );
        this.nextMatch.set(MatchUtil.nextMatch(matches));
        this.loaded.set(true);
        this.loading.set(false);
        this.contentKey.set(this.season());
      });

    // Without a season in the URL (/championship) the newest season is shown.
    this.sub = combineLatest([this.route.params, this.championshipService.getSeasons()]).subscribe({
      next: ([params, seasons]) => {
        this.seasons.set(seasons);
        this.season.set(params['season'] ?? seasons[0]?.key ?? '');
        this.load();
      },
      error: (error: unknown) => this.showError(error),
    });

    this.titleService.setTitle('HV TDP Stainz: Meisterschaft');
    this.metaTagService.updateTag({
      name: 'description',
      content:
        'Informationen über die Situation in der Meisterschaft vom HV TDP Stainz in der STT Meisterschaft.',
    });
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
    this.loadSub?.unsubscribe();
  }

  load() {
    if (!this.season()) {
      return;
    }
    this.loading.set(true);
    this.failed.set(false);
    this.loads.next(this.season());
  }

  /** Season notes may contain several paragraphs (blank lines). */
  paragraphs(text: string | null | undefined): string[] {
    return (text ?? '')
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean);
  }

  private showError(error: unknown) {
    this.loaded.set(true);
    this.loading.set(false);
    this.failed.set(true);
    this.errorText.set(ErrorUtil.message(error));
  }

  isOwn(team: string): boolean {
    return MatchUtil.isOwnTeam(team);
  }

  outcome(match: MatchInfo): MatchOutcome | null {
    return MatchUtil.outcome(match);
  }

  matchMeta(match: MatchInfo): string {
    const date = MatchUtil.formatDateTime(match).split(' · ')[0];
    return [match.label, date].filter(Boolean).join(' · ');
  }

  reportFor(match: MatchInfo): number | null {
    return this.reports().get(match.id) ?? null;
  }

  additionalInfo(match: MatchInfo): string {
    const info = (match.additionalInfo ?? '').trim();
    return !info || info === '*' || info.startsWith('(') ? info : `(${info})`;
  }

  scorerInitials(name: string): string {
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toUpperCase();
  }

  /** The newest season is still running (or the last one played): its table is the current one. */
  get isNewestSeason(): boolean {
    return this.season() === this.seasons()[0]?.key;
  }

  /** "STT-Meisterschaft · Liga B"; the earlier cups (Südweststeirercup, Grenzlandcup) stand alone. */
  get competitionName(): string {
    const league = this.seasonInfo()?.league ?? '';
    if (/cup/i.test(league)) {
      return league;
    }
    return ['STT-Meisterschaft', league].filter(Boolean).join(' · ');
  }

  get standingsNote(): string {
    if (!this.standings().length) {
      return '';
    }
    return this.isNewestSeason ? 'Aktueller Tabellenstand' : 'Abschlusstabelle';
  }
}
