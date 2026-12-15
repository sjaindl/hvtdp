import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { MatchCardComponent } from '../../../ui/match-card/match-card.component';
import { TournamentLiveService } from '../../tournament-live.service';

/** Video id of a YouTube link (watch, live, embed, shorts, youtu.be). */
export function youtubeId(url: string | null | undefined): string | null {
  const match =
    /(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?(?:.*&)?v=|live\/|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(
      url ?? ''
    );
  return match ? match[1] : null;
}

/**
 * Livestream (design: "Turnierplaner / Livestream"): the YouTube player (youtube-nocookie, loaded only after a
 * click, like on the club website) and beside it the live scores.
 */
@Component({
  selector: 'app-livestream',
  templateUrl: './livestream.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatchCardComponent, EmptyStateComponent],
})
export class LivestreamComponent {
  private live = inject(TournamentLiveService);
  private sanitizer = inject(DomSanitizer);

  readonly playing = signal(false);
  readonly view = computed(() => this.live.view()!);
  readonly url = computed(() => this.view().tournament.livestreamUrl);
  readonly videoId = computed(() => youtubeId(this.url()));
  readonly embedUrl = computed(() => {
    const id = this.videoId();
    return id
      ? this.sanitizer.bypassSecurityTrustResourceUrl(
          `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`
        )
      : null;
  });

  /** Live matches, or the next ones while none is running. */
  readonly matches = computed(() =>
    this.view().live.length ? this.view().live : this.view().upcoming(1)
  );
}
