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

const PLAYER_OF_SEASON_VOTING_COOKIE_KEY = 'player_of_season_voted';

@Component({
  selector: 'app-player-of-the-season',
  templateUrl: './playeroftheseason.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterModule,
    EmptyStateComponent,
    PageIntroComponent,
    VoteBarComponent,
    SlidingIndicatorDirective,
    ContentSwapDirective,
  ],
})
export class PlayerOfTheSeasonComponent implements OnInit, OnDestroy {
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
  readonly candidates = signal<PollOption[]>([]);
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
    this.canVote.set(!this.cookieService.check(PLAYER_OF_SEASON_VOTING_COOKIE_KEY));
    this.load();

    this.titleService.setTitle('HV TDP Stainz: Spieler der Saison');
    this.metaTagService.updateTag({
      name: 'description',
      content: 'Wähle den Spieler der Saison vom HV TDP Stainz.',
    });
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }

  get votingOpen(): boolean {
    return this.poll()?.open ?? false;
  }

  load() {
    this.sub?.unsubscribe();
    this.loading.set(true);
    this.failed.set(false);
    // Without a year in the URL (/playeroftheseason) the newest voting is shown.
    this.sub = combineLatest([this.route.params, this.pollService.getPolls('playerOfTheYear')])
      .pipe(
        switchMap(([params, polls]) => {
          this.polls.set(polls);
          this.season.set(params['season'] ?? polls[0]?.year ?? '');
          this.poll.set(polls.find((poll) => poll.year === this.season()) ?? null);
          this.selected.set(null);
          return this.poll()
            ? this.pollService.getOptions('playerOfTheYear', this.season())
            : of([]);
        })
      )
      .subscribe({
        next: (options) => {
          const lastName = (name: string) => name.split(' ').slice(-1)[0] ?? name;
          this.candidates.set(
            [...options].sort(
              (a, b) =>
                lastName(a.name).localeCompare(lastName(b.name), 'de-DE') ||
                a.name.localeCompare(b.name)
            )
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
        this.cookieService.set(PLAYER_OF_SEASON_VOTING_COOKIE_KEY, 'true', 1 / 24); // expires after 1 hour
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
}
