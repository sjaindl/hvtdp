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
import { Player, byGamesThenName } from '../shared/player';
import { ErrorUtil } from '../shared/utils/error.util';
import { ContentSwapDirective } from '../ui/content-swap/content-swap.directive';
import { EmptyStateComponent } from '../ui/empty-state/empty-state.component';
import { PageIntroComponent } from '../ui/page-intro/page-intro.component';
import { PlayerCardComponent } from '../ui/player-card/player-card.component';
import { SlidingIndicatorDirective } from '../ui/sliding-indicator/sliding-indicator.directive';
import { Stat, StatGridComponent } from '../ui/stat-grid/stat-grid.component';

interface PositionGroup {
  position: string;
  title: string;
  players: Player[];
}

const POSITION_ORDER = ['Tormann', 'Verteidiger', 'Mittelfeld', 'Stürmer'];
const GROUP_TITLES: Record<string, string> = {
  Tormann: 'Tormänner',
  Verteidiger: 'Verteidigung',
  Mittelfeld: 'Mittelfeld',
  Stürmer: 'Sturm',
};

@Component({
  selector: 'app-team',
  templateUrl: './team.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterModule,
    EmptyStateComponent,
    PageIntroComponent,
    PlayerCardComponent,
    SlidingIndicatorDirective,
    ContentSwapDirective,
    StatGridComponent,
  ],
})
export class TeamComponent implements OnInit {
  private clubService = inject(ClubService);
  private titleService = inject(Title);
  private metaTagService = inject(Meta);

  readonly squadPlayers = signal<Player[]>([]);
  readonly activePlayers = signal<Player[]>([]);
  readonly positionGroups = signal<PositionGroup[]>([]);
  readonly selectedPosition = signal<string | null>(null);
  readonly loaded = signal(false);
  readonly failed = signal(false);
  readonly errorText = signal('');

  /** "Stand 12/2025", from the squad list date maintained in Strapi (team page). */
  readonly asOf = signal('');

  ngOnInit() {
    this.load();
    this.titleService.setTitle('HV TDP Stainz: Unsere Mannschaft');
    this.metaTagService.updateTag({
      name: 'description',
      content: 'Information über die Spieler im Kader des HV TDP Stainz.',
    });
  }

  load() {
    this.failed.set(false);
    this.clubService
      .getTeamPage()
      .subscribe((page) => this.asOf.set(TeamComponent.formatAsOf(page?.squadAsOf)));
    this.clubService.getPlayers('Kader').subscribe({
      next: (players) => {
        this.squadPlayers.set(this.sortPlayers(players));
        this.positionGroups.set(this.buildPositionGroups(this.squadPlayers()));
        this.loaded.set(true);
      },
      error: (error: unknown) => {
        this.loaded.set(true);
        this.failed.set(true);
        this.errorText.set(ErrorUtil.message(error));
      },
    });
    this.clubService
      .getPlayers('Aktiv')
      .subscribe((players) => this.activePlayers.set(this.sortPlayers(players)));
  }

  readonly visibleGroups = computed(() => {
    const position = this.selectedPosition();
    return position
      ? this.positionGroups().filter((group) => group.position === position)
      : this.positionGroups();
  });

  readonly foundingMembers = computed(
    () => this.squadPlayers().filter((player) => player.memberSinceYear === 2014).length
  );

  /** The top scorer's card is left out while nobody has scored. */
  readonly topScorer = computed(() => {
    const top = [...this.squadPlayers()].sort((a, b) => b.goals - a.goals)[0];
    return top?.goals ? top : null;
  });

  readonly stats = computed<Stat[]>(() => {
    const top = this.topScorer();
    return [
      { value: this.squadPlayers().length, label: 'Spieler im Kader' },
      { value: this.foundingMembers(), label: 'seit der Gründung 2014 dabei' },
      ...(top ? [{ value: top.goals, label: `Tore von ${top.firstName} ${top.lastName}` }] : []),
    ];
  });

  /** "2025-12-01" → "Stand 12/2025". */
  static formatAsOf(date: string | null | undefined): string {
    const match = /^(\d{4})-(\d{2})/.exec(date ?? '');
    return match ? `Stand ${match[2]}/${match[1]}` : '';
  }

  /** Most games first (also within each position group), alphabetically when equal. */
  private sortPlayers(players: Player[]): Player[] {
    return [...(players ?? [])].sort(byGamesThenName);
  }

  private buildPositionGroups(players: Player[]): PositionGroup[] {
    const grouped = new Map<string, Player[]>();
    players.forEach((player) => {
      const key = player.position || 'Weitere Positionen';
      grouped.set(key, [...(grouped.get(key) ?? []), player]);
    });
    const rank = (position: string) => {
      const index = POSITION_ORDER.indexOf(position);
      return index === -1 ? Number.MAX_SAFE_INTEGER : index;
    };
    return [...grouped.entries()]
      .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, 'de-DE'))
      .map(([position, groupPlayers]) => ({
        position,
        title: GROUP_TITLES[position] ?? position,
        players: groupPlayers,
      }));
  }
}
