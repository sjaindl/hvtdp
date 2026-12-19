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
  birthday: 'Geburtstag',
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
  /** Types this site doesn't know yet show as a plain "Termin". */
  readonly typeLabel =
    this.entry.category === 'ausflug'
      ? 'Ausflug'
      : (TYPE_LABELS[this.entry.type] ?? TYPE_LABELS.termin);
  readonly route = this.entry.link && 'route' in this.entry.link ? this.entry.link.route : null;
  readonly url = this.entry.link && 'url' in this.entry.link ? this.entry.link.url : null;

  /** "Sa, 09.01.2027 · 12:30 Uhr", multi-day "Sa, 30.08.2026 · 18:00 Uhr – Mi, 02.09.2026" */
  readonly dateLabel = [
    MatchUtil.formatDateTime({ kickoff: this.entry.start, hasTime: this.entry.hasTime }),
    this.entry.end && MatchUtil.formatDateTime({ kickoff: this.entry.end, hasTime: false }),
  ]
    .filter(Boolean)
    .join(' – ');
}
