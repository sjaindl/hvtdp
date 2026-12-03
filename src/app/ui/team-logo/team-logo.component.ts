import { Component, Input, ChangeDetectionStrategy, inject } from '@angular/core';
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

  @Input({ required: true }) name = '';
  /** `sm`: 28px for table rows and results, `lg`: 56px for the match widgets. */
  @Input() size: 'sm' | 'lg' = 'sm';

  get isOwn(): boolean {
    return MatchUtil.isOwnTeam(this.name);
  }

  get logoUrl(): string | null {
    return this.teams.logoUrl(this.name);
  }

  get boxClass(): string {
    const size = this.size === 'lg' ? 'h-14 w-14' : 'h-7 w-7';
    // Logos keep a white background in dark mode: many are black on transparent.
    const background = this.isOwn
      ? 'bg-pink-50'
      : this.logoUrl
        ? 'bg-white ring-1 ring-gray-100 dark:bg-white'
        : 'bg-gray-100';
    return `${size} ${background}`;
  }

  get initials(): string {
    return MatchUtil.initials(this.name);
  }
}
