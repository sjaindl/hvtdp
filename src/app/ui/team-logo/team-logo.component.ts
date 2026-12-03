import { Component, ChangeDetectionStrategy, computed, inject, input } from '@angular/core';
import { TeamService } from '../../services/team.service';
import { MatchUtil } from '../../shared/utils/match.util';

/**
 * A team's logo: the club logo for HV TDP Stainz, the opponent's logo from Strapi, otherwise its initials.
 * Decorative (`alt=""`), the team name is always shown next to it.
 */
@Component({
  selector: 'app-team-logo',
  standalone: true,
  host: { class: 'block shrink-0' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './team-logo.component.html',
})
export class TeamLogoComponent {
  private teams = inject(TeamService);

  readonly name = input.required<string>();
  /** `sm`: 28px for table rows and results, `lg`: 56px for the match widgets. */
  readonly size = input<'sm' | 'lg'>('sm');

  /** The own logo is shown like the opponents' ones, at the same size. */
  readonly logoUrl = computed(() =>
    MatchUtil.isOwnTeam(this.name()) ? 'hvtdp.png' : this.teams.logoUrl(this.name())
  );

  readonly boxClass = computed(() => {
    const size = this.size() === 'lg' ? 'h-14 w-14' : 'h-7 w-7';
    // Logos keep a white background in dark mode: many are black on transparent.
    const background = this.logoUrl()
      ? 'bg-white ring-1 ring-gray-100 dark:bg-white'
      : 'bg-gray-100';
    return `${size} ${background}`;
  });

  readonly initials = computed(() => MatchUtil.initials(this.name()));

  constructor() {
    this.teams.loadLogos();
  }
}
