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

  /** Former players often have no games recorded: "0 Spiele" would be wrong there. */
  get hasGames(): boolean {
    if (this.player.squad === 'Ehemalig' && !this.player.games) {
      return false;
    }
    return this.player.games !== null && this.player.games !== undefined;
  }

  get hasGoals(): boolean {
    return this.player.goals !== null && this.player.goals !== undefined;
  }

  /** Former players: "Dabei 2015–2019" (or "Dabei ab 2015" without a last year). */
  get formerPeriod(): string {
    const { memberSinceYear: from, leftYear: to } = this.player;
    if (this.player.squad !== 'Ehemalig' || !from) {
      return '';
    }
    return to && to !== from ? `Dabei ${from}–${to}` : to ? `Dabei ${from}` : `Dabei ab ${from}`;
  }

  get name(): string {
    return `${this.player.firstName} ${this.player.lastName}`;
  }
}
