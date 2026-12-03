import { Injectable, inject, signal } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Team } from '../shared/team';
import { MatchUtil } from '../shared/utils/match.util';
import { StrapiMedia, mediaUrl } from '../shared/utils/media.util';
import { CmsService } from './cms.service';

interface StrapiTeam {
  name: string;
  /** One spelling variant per line. */
  aliases: string | null;
  logo: StrapiMedia | null;
}

/** Opponents' logos from Strapi; team names in standings and matches are free text, so they are matched by `MatchUtil.teamKey`. */
@Injectable({ providedIn: 'root' })
export class TeamService {
  private static readonly RETRY_DELAY = 30_000;

  private cms = inject(CmsService);

  /** Logo URL per team key (name and aliases). Empty until loaded; without logos the initials are shown. */
  private readonly logos = signal(new Map<string, string>());
  private loading = false;
  private loaded = false;
  /** After a failed load, no new request before this time (ms), so a CMS outage is not hit per logo. */
  private retryAfter = 0;

  getTeams(): Observable<Team[]> {
    return this.cms.getCollection<StrapiTeam>('teams', { 'populate[0]': 'logo' }).pipe(
      map((teams) =>
        teams.map((team) => ({
          name: team.name,
          aliases: (team.aliases ?? '')
            .split('\n')
            .map((alias) => alias.trim())
            .filter(Boolean),
          // Logos are shown at up to 56px, Strapi's thumbnail (156px) is sharp enough.
          logoUrl: mediaUrl(team.logo, 'thumbnail'),
        }))
      )
    );
  }

  /** Logo of a team by any of its spellings, or null. */
  logoUrl(team: string): string | null {
    return this.logos().get(MatchUtil.teamKey(team)) ?? null;
  }

  /** Loads the logos once; after a failed load the next call (e.g. the next page's logos) requests again. */
  loadLogos() {
    if (this.loaded || this.loading || Date.now() < this.retryAfter) {
      return;
    }
    this.loading = true;
    this.getTeams().subscribe({
      next: (teams) => {
        const logos = new Map<string, string>();
        for (const team of teams) {
          for (const name of [team.name, ...team.aliases]) {
            if (team.logoUrl) {
              logos.set(MatchUtil.teamKey(name), team.logoUrl);
            }
          }
        }
        this.loaded = true;
        this.loading = false;
        this.logos.set(logos);
      },
      // The initials stay until a later call loads the logos (CmsService does not keep failed loads).
      error: () => {
        this.loading = false;
        this.retryAfter = Date.now() + TeamService.RETRY_DELAY;
      },
    });
  }
}
