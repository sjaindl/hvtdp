import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { environment } from '@hvtdp/environment';
import { TournamentLiveService } from '../tournament-live.service';
import { STATUS_LABELS, formatDay } from '../tournament-view';

/**
 * Hero of the overview (design: "Turnierplaner / Übersicht", Hero): status, name, date, venue and format, the
 * buttons to the livestream and the table, and on desktop the click-to-load stream preview.
 */
@Component({
  selector: 'app-tournament-hero',
  templateUrl: './tournament-hero.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
})
export class TournamentHeroComponent {
  readonly live = inject(TournamentLiveService);
  readonly statusLabels = STATUS_LABELS;

  readonly day = computed(() => {
    const tournament = this.live.view()?.tournament;
    return tournament ? formatDay(tournament.date, tournament.startTime) : '';
  });

  /** Background of the stream preview: the tournament image (uploads come as paths of the CMS). */
  readonly previewBackground = computed(() => {
    const image = this.live.view()?.tournament.image;
    if (!image) return null;
    const url = image.startsWith('/') ? `${environment.cmsUrl}${image}` : image;
    return `linear-gradient(rgb(0 0 77 / 0.6), rgb(0 0 77 / 0.75)), url("${url}")`;
  });
}
