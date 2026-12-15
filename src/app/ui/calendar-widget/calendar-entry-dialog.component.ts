import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { CalendarEntry, CalendarEntryType } from '../../shared/calendar';
import { MatchUtil } from '../../shared/utils/match.util';

const TYPE_LABELS: Record<CalendarEntryType, string> = {
  match: 'Spiel',
  'club-event': 'Veranstaltung',
  hallenturnier: 'Hallenturnier',
  tournament: 'Turnier',
  termin: 'Termin',
};

/** Design: "Dialog/Termin" – details of a calendar entry with a link to its page. */
@Component({
  selector: 'app-calendar-entry-dialog',
  standalone: true,
  imports: [MatDialogModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './calendar-entry-dialog.component.html',
})
export class CalendarEntryDialogComponent {
  readonly entry = inject<CalendarEntry>(MAT_DIALOG_DATA);
  readonly typeLabel = TYPE_LABELS[this.entry.type];
  readonly route = this.entry.link && 'route' in this.entry.link ? this.entry.link.route : null;
  readonly url = this.entry.link && 'url' in this.entry.link ? this.entry.link.url : null;

  /** "Sa, 09.01.2027 · 12:30 Uhr", multi-day "Fr, 30.08.2026 – Mo, 02.09.2026" */
  readonly dateLabel = this.entry.end
    ? `${MatchUtil.formatDateTime({ kickoff: this.entry.start, hasTime: false })} – ${MatchUtil.formatDateTime({ kickoff: this.entry.end, hasTime: false })}`
    : MatchUtil.formatDateTime({ kickoff: this.entry.start, hasTime: this.entry.hasTime });
}
