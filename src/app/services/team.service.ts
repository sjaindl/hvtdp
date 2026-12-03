import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of } from 'rxjs';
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
  private cms = inject(CmsService);

  /** Logo URL per team key (name and aliases). Empty until loaded; without logos the initials are shown. */
  private readonly logos = toSignal(
    this.getTeams().pipe(
      map((teams) => {
        const logos = new Map<string, string>();
        for (const team of teams) {
          for (const name of [team.name, ...team.aliases]) {
            if (team.logoUrl) {
              logos.set(MatchUtil.teamKey(name), team.logoUrl);
            }
          }
        }
        return logos;
      }),
      catchError(() => of(new Map<string, string>()))
    ),
    { initialValue: new Map<string, string>() }
  );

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
}
