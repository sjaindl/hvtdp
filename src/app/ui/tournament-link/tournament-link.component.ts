import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { TournamentLinkService } from '../../services/tournament-link.service';

/**
 * Button from an event page to its tournament in the Turnierplaner ("Live-Spielplan" while it runs); renders
 * nothing without a public tournament. Pass the club event's slug or, for the Hallenturnier, a slug prefix
 * ("hallenturnier-").
 */
@Component({
  selector: 'app-tournament-link',
  templateUrl: './tournament-link.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
})
export class TournamentLinkComponent {
  private service = inject(TournamentLinkService);

  readonly clubEvent = input<string>();
  readonly slugPrefix = input<string>();

  readonly link = rxResource({
    params: () => ({ clubEvent: this.clubEvent(), slugPrefix: this.slugPrefix() }),
    stream: ({ params }) => this.service.find(params),
  });
}
