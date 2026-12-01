import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { Player } from '../../shared/player';
import { ZoomableDirective } from '../image-viewer/zoomable.directive';
import { TiltDirective } from '../tilt/tilt.directive';

/** Design: "Card/Player" – photo, position, name, member since, games and goals. */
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

  get hasGames(): boolean {
    return this.player.games !== null && this.player.games !== undefined;
  }

  get hasGoals(): boolean {
    return this.player.goals !== null && this.player.goals !== undefined;
  }

  get name(): string {
    return `${this.player.firstName} ${this.player.lastName}`;
  }
}
