import {
  Component,
  OnDestroy,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  signal,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { CookieService } from 'ngx-cookie-service';
import { Subscription, combineLatest, of, switchMap } from 'rxjs';
import { PollService } from '../services/poll.service';
import { Poll, PollOption } from '../shared/poll';
import { ErrorUtil } from '../shared/utils/error.util';
import { ContentSwapDirective } from '../ui/content-swap/content-swap.directive';
import { EmptyStateComponent } from '../ui/empty-state/empty-state.component';
import { PageIntroComponent } from '../ui/page-intro/page-intro.component';
import { SlidingIndicatorDirective } from '../ui/sliding-indicator/sliding-indicator.directive';
import { ToastService } from '../ui/toast/toast.service';
import { VoteBarComponent } from '../ui/vote-bar/vote-bar.component';
import { VideoCardComponent } from '../video-card/video-card.component';

const GOAL_OF_SEASON_VOTING_COOKIE_KEY = 'goal_of_season_voted';

@Component({
  selector: 'app-goal-of-the-season',
  templateUrl: './goaloftheseason.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterModule,
    EmptyStateComponent,
    PageIntroComponent,
    VideoCardComponent,
    VoteBarComponent,
    SlidingIndicatorDirective,
    ContentSwapDirective,
  ],
})
export class GoalOfTheSeasonComponent implements OnInit, OnDestroy {
  private cookieService = inject(CookieService);
  private pollService = inject(PollService);
  private route = inject(ActivatedRoute);
  private titleService = inject(Title);
  private metaTagService = inject(Meta);
  private toastService = inject(ToastService);

  /** Years with a voting, newest first. */
  readonly polls = signal<Poll[]>([]);
  readonly poll = signal<Poll | null>(null);
  readonly season = signal('');
  /** Nominated goals (options with a video). */
  readonly candidates = signal<PollOption[]>([]);
  /** Options without a nominated video. */
  readonly optionsWithoutVideo = signal<PollOption[]>([]);
  readonly selected = signal<PollOption | null>(null);
  readonly canVote = signal(false);
  readonly busy = signal(false);
  readonly loaded = signal(false);
  readonly failed = signal(false);
  readonly loading = signal(false);
  /** Season of the content on screen; changing it plays the content entrance animation. */
  readonly contentKey = signal('');
  readonly errorText = signal('');

  private sub?: Subscription;

  ngOnInit() {
    this.canVote.set(!this.cookieService.check(GOAL_OF_SEASON_VOTING_COOKIE_KEY));
    this.load();

    this.titleService.setTitle('HV TDP Stainz: Tor der Saison');
    this.metaTagService.updateTag({
      name: 'description',
      content: 'Wähle das Tor der Saison vom HV TDP Stainz.',
    });
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }

  get votingOpen(): boolean {
    return this.poll()?.open ?? false;
  }

  get surveyLink(): string | null {
    return this.poll()?.surveyUrl ?? null;
  }

  load() {
    this.sub?.unsubscribe();
    this.loading.set(true);
    this.failed.set(false);
    // Without a year in the URL (/goaloftheseason) the newest voting is shown.
    this.sub = combineLatest([this.route.params, this.pollService.getPolls('goalOfTheYear')])
      .pipe(
        switchMap(([params, polls]) => {
          this.polls.set(polls);
          this.season.set(params['season'] ?? polls[0]?.year ?? '');
          this.poll.set(polls.find((poll) => poll.year === this.season()) ?? null);
          this.selected.set(null);
          return this.poll() ? this.pollService.getOptions('goalOfTheYear', this.season()) : of([]);
        })
      )
      .subscribe({
        next: (options) => {
          // Oldest goal first, as the season went.
          this.candidates.set(
            options
              .filter((option) => option.video)
              .sort(
                (a, b) => (a.match?.kickoff?.getTime() ?? 0) - (b.match?.kickoff?.getTime() ?? 0)
              )
          );
          this.optionsWithoutVideo.set(
            options
              .filter((option) => !option.video)
              .sort((a, b) => this.lastName(a.name).localeCompare(this.lastName(b.name), 'de-DE'))
          );
          this.loaded.set(true);
          this.loading.set(false);
          this.contentKey.set(this.season());
        },
        error: (error: unknown) => {
          this.loaded.set(true);
          this.loading.set(false);
          this.failed.set(true);
          this.errorText.set(ErrorUtil.message(error));
        },
      });
  }

  choose(option: PollOption) {
    if (this.votingOpen && this.canVote()) {
      this.selected.set(option);
    }
  }

  vote() {
    const selected = this.selected();
    if (!selected) {
      return;
    }
    this.busy.set(true);
    this.pollService.vote(selected).subscribe({
      next: () => {
        this.cookieService.set(GOAL_OF_SEASON_VOTING_COOKIE_KEY, 'true', 1 / 24); // expires after 1 hour
        this.canVote.set(false);
        this.busy.set(false);
        this.toastService.show('Deine Stimme wurde gezählt');
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.toastService.showError('Senden fehlgeschlagen', error, 'Erneut', () => this.vote());
      },
    });
  }

  /** "Treffer zum 2:0 · HV TDP Stainz – STT Pichler" */
  candidateMeta(candidate: PollOption): string {
    const goal = candidate.video?.description ? `Treffer zum ${candidate.video.description}` : '';
    const match = candidate.match
      ? (candidate.match.title ?? `${candidate.match.homeTeam} – ${candidate.match.awayTeam}`)
      : '';
    return [goal, match].filter(Boolean).join(' · ');
  }

  private lastName(fullName: string): string {
    return fullName.split(' ').slice(-1)[0] ?? fullName;
  }
}
