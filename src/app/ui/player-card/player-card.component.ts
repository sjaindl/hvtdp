import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { Player } from '../../shared/player';
import { ZoomableDirective } from '../image-viewer/zoomable.directive';
import { TiltDirective } from '../tilt/tilt.directive';

/** Design: "Card/Player" – photo, position, name, member since (former players: period), games and goals. */
@Component({
  selector: 'app-player-card',
  standalone: true,
  imports: [ZoomableDirective, TiltDirective],
  host: { class: 'block perspective-distant' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './player-card.component.html',
})
export class PlayerCardComponent {
  @Input({ required: true }) player!: Player;
  /** Position label shown above the name (e.g. "Tormann"); omit for members without a position. */
  @Input() position = '';
  /** Former players: show their years in the club ("Dabei …"); the Hall of Fame leaves them out. */
  @Input() showFormerPeriod = true;

  /** Former players: "Dabei 2015–2019", "Dabei 2025" (same or unknown last year) or "Dabei bis 2019" (unknown first year). */
  get formerPeriod(): string {
    const { memberSinceYear: from, leftYear: to } = this.player;
    if (this.player.squad !== 'Ehemalig' || !this.showFormerPeriod || (!from && !to)) {
      return '';
    }
    if (!from) {
      return `Dabei bis ${to}`;
    }
    return to && to !== from ? `Dabei ${from}–${to}` : `Dabei ${from}`;
  }

  get name(): string {
    return `${this.player.firstName} ${this.player.lastName}`;
  }
}
