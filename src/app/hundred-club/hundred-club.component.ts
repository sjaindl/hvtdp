import {
  Component,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  computed,
  signal,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ClubService } from '../services/club.service';
import { Player } from '../shared/player';
import { ErrorUtil } from '../shared/utils/error.util';
import { EmptyStateComponent } from '../ui/empty-state/empty-state.component';
import { PageIntroComponent } from '../ui/page-intro/page-intro.component';
import { PlayerCardComponent } from '../ui/player-card/player-card.component';
import { Stat, StatGridComponent } from '../ui/stat-grid/stat-grid.component';

/** Players of every status with at least 100 games, plus the ones close to it. */
@Component({
  selector: 'app-hundred-club',
  templateUrl: './hundred-club.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyStateComponent, PageIntroComponent, PlayerCardComponent, StatGridComponent],
})
export class HundredClubComponent implements OnInit {
  private clubService = inject(ClubService);
  private titleService = inject(Title);
  private metaTagService = inject(Meta);

  readonly MEMBERSHIP = 100;
  /** Players this many games short of the club show up as "Bald im Club". */
  private readonly CANDIDATE_RANGE = 10;

  readonly players = signal<Player[]>([]);
  readonly loaded = signal(false);
  readonly failed = signal(false);
  readonly errorText = signal('');

  readonly members = computed(() =>
    this.byGames(this.players().filter((player) => player.games >= this.MEMBERSHIP))
  );

  readonly candidates = computed(() =>
    this.byGames(
      this.players().filter(
        (player) =>
          player.games < this.MEMBERSHIP && player.games >= this.MEMBERSHIP - this.CANDIDATE_RANGE
      )
    )
  );

  readonly totalGames = computed(() =>
    this.members().reduce((sum, player) => sum + player.games, 0)
  );

  /** "Platz N" per member: players with the same number of games share a place (1, 2, 2, 4). */
  readonly places = computed(() => {
    const members = this.members();
    return members.map((player) => members.findIndex((other) => other.games === player.games) + 1);
  });

  readonly stats = computed<Stat[]>(() => {
    const [top] = this.members();
    return [
      { value: this.members().length, label: 'Spieler im Club' },
      { value: this.totalGames(), label: 'Spiele gemeinsam' },
      { value: top.games, label: `Spiele von ${top.firstName} ${top.lastName}` },
    ];
  });

  ngOnInit() {
    this.load();
    this.titleService.setTitle('HV TDP Stainz: 100er Club');
    this.metaTagService.updateTag({
      name: 'description',
      content: 'Der 100er Club des HV TDP Stainz: alle Spieler mit 100 Spielen und mehr.',
    });
  }

  load() {
    this.failed.set(false);
    this.clubService.getPlayers().subscribe({
      next: (players) => {
        this.players.set(players);
        this.loaded.set(true);
      },
      error: (error: unknown) => {
        this.loaded.set(true);
        this.failed.set(true);
        this.errorText.set(ErrorUtil.message(error));
      },
    });
  }

  gamesToGo(player: Player): string {
    const missing = this.MEMBERSHIP - player.games;
    return `Noch ${missing} ${missing === 1 ? 'Spiel' : 'Spiele'}`;
  }

  /** Most games first; ties keep the last-name order from Strapi. */
  private byGames(players: Player[]): Player[] {
    return [...players].sort((a, b) => b.games - a.games);
  }
}
