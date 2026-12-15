import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { today } from '@hvtdp/shared/tournament';
import { Match, MatchStatus } from '../../../tournament/tournament.model';
import { formatTime } from '../../../tournament/tournament-view';
import { AdminApiService } from '../../admin-api.service';
import { MatchInput } from '../../admin.model';
import { AdminTournamentService } from '../../admin-tournament.service';
import { viennaIso } from '../../admin-time';
import { AdminSheetComponent } from '../sheet/admin-sheet.component';

interface MatchDraft {
  time: string;
  field: string;
  status: MatchStatus;
  homeScore: number | null;
  awayScore: number | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  /** Own playing time; empty = the tournament's default. */
  duration: number | null;
}

/**
 * "Spiel bearbeiten": kick-off, field, status and result of one match (corrections after the game, moving a
 * match). Goals entered as events stay; a changed score here only changes the result.
 */
@Component({
  selector: 'app-match-edit-sheet',
  templateUrl: './match-edit-sheet.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, AdminSheetComponent],
})
export class MatchEditSheetComponent implements OnInit {
  readonly store = inject(AdminTournamentService);
  private api = inject(AdminApiService);

  readonly match = input.required<Match>();
  readonly closed = output<void>();

  readonly draft = signal<MatchDraft | null>(null);
  readonly statuses: [MatchStatus, string][] = [
    ['scheduled', 'Geplant'],
    ['live', 'Live'],
    ['finished', 'Beendet'],
  ];

  ngOnInit() {
    const match = this.match();
    this.draft.set({
      time: formatTime(match.scheduledAt),
      field: match.field ?? '',
      status: match.status,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      homePenalties: match.homePenalties,
      awayPenalties: match.awayPenalties,
      duration: match.duration,
    });
  }

  fields() {
    return this.store.tournament()?.fields ?? [];
  }

  defaultDuration() {
    return this.store.tournament()?.matchDuration ?? 10;
  }

  knockout() {
    return !this.match().group;
  }

  async save() {
    const draft = this.draft()!;
    const match = this.match();
    const date = match.scheduledAt
      ? today(new Date(match.scheduledAt))
      : (this.store.tournament()?.date ?? null);
    const data: MatchInput = {
      field: draft.field || null,
      status: draft.status,
      homeScore: draft.homeScore ?? null,
      awayScore: draft.awayScore ?? null,
      homePenalties: this.knockout() ? (draft.homePenalties ?? null) : null,
      awayPenalties: this.knockout() ? (draft.awayPenalties ?? null) : null,
      duration: draft.duration || null,
    };
    if (date && /^\d{2}:\d{2}$/.test(draft.time)) data.scheduledAt = viennaIso(date, draft.time);
    const done = await this.store.run(() => this.api.updateMatch(match.id, data), 'Gespeichert.');
    if (done) this.closed.emit();
  }
}
