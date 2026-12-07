import {
  Component,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  computed,
  signal,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterModule } from '@angular/router';
import { ClubService } from '../services/club.service';
import { Player } from '../shared/player';
import { ErrorUtil } from '../shared/utils/error.util';
import { EmptyStateComponent } from '../ui/empty-state/empty-state.component';
import { PageIntroComponent } from '../ui/page-intro/page-intro.component';
import { PlayerCardComponent } from '../ui/player-card/player-card.component';
import { Stat, StatGridComponent } from '../ui/stat-grid/stat-grid.component';

/** Hall of Fame: players who no longer play (status "Ehemalig" in Strapi), most games first. */
@Component({
  selector: 'app-hall-of-fame',
  templateUrl: './hall-of-fame.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterModule,
    EmptyStateComponent,
    PageIntroComponent,
    PlayerCardComponent,
    StatGridComponent,
  ],
})
export class HallOfFameComponent implements OnInit {
  private clubService = inject(ClubService);
  private titleService = inject(Title);
  private metaTagService = inject(Meta);

  readonly players = signal<Player[]>([]);
  readonly loaded = signal(false);
  readonly failed = signal(false);
  readonly errorText = signal('');

  readonly totalGoals = computed(() =>
    this.players().reduce((sum, player) => sum + player.goals, 0)
  );

  /** The top scorer's card is left out while nobody has scored. */
  readonly topScorer = computed(() => {
    const top = [...this.players()].sort((a, b) => b.goals - a.goals)[0];
    return top?.goals ? top : null;
  });

  readonly stats = computed<Stat[]>(() => {
    const top = this.topScorer();
    return [
      { value: this.players().length, label: 'ehemalige Spieler' },
      { value: this.totalGoals(), label: 'Tore für den HV TDP' },
      ...(top ? [{ value: top.goals, label: `Tore von ${top.firstName} ${top.lastName}` }] : []),
    ];
  });

  ngOnInit() {
    this.load();
    this.titleService.setTitle('HV TDP Stainz: Hall of Fame');
    this.metaTagService.updateTag({
      name: 'description',
      content: 'Hall of Fame des HV TDP Stainz: ehemalige Spieler mit ihren Spielen und Toren.',
    });
  }

  load() {
    this.failed.set(false);
    this.clubService.getPlayers('Ehemalig').subscribe({
      next: (players) => {
        // Most games first, alphabetically (last, then first name) when equal.
        this.players.set(
          [...players].sort(
            (a, b) =>
              b.games - a.games ||
              a.lastName.localeCompare(b.lastName, 'de') ||
              a.firstName.localeCompare(b.firstName, 'de')
          )
        );
        this.loaded.set(true);
      },
      error: (error: unknown) => {
        this.loaded.set(true);
        this.failed.set(true);
        this.errorText.set(ErrorUtil.message(error));
      },
    });
  }
}
