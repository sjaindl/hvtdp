import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { CalendarService } from '../../services/calendar.service';
import { CalendarEntry } from '../../shared/calendar';
import { CalendarUtil } from '../../shared/utils/calendar.util';
import { CalendarEntryDialogComponent } from './calendar-entry-dialog.component';

/** How many dates the list shows without a selected day. */
const UPCOMING = 4;

/** A multi-day entry marks at most this many days. */
const MAX_DAYS = 31;

interface CalendarDay {
  date: Date;
  key: string;
  inMonth: boolean;
  today: boolean;
  entries: CalendarEntry[];
  label: string;
}

/**
 * Design: "Widget/Calendar" – the club's dates on the home page: a month grid (dots mark days with dates, a tap on
 * one shows only that day) and the next dates below it. An entry opens `CalendarEntryDialogComponent`. Hidden while
 * loading and when the calendar is empty.
 */
@Component({
  selector: 'app-calendar-widget',
  standalone: true,
  host: { class: 'block', '[class.hidden]': '!entries().length' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './calendar-widget.component.html',
})
export class CalendarWidgetComponent {
  private dialog = inject(MatDialog);

  readonly weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  readonly entries = toSignal(inject(CalendarService).getEntries(), { initialValue: [] });

  private readonly today = CalendarUtil.startOfDay(new Date());
  readonly month = signal(CalendarUtil.startOfMonth(this.today));
  readonly selectedDay = signal<Date | null>(null);

  readonly monthLabel = computed(() => CalendarUtil.monthLabel(this.month()));

  /** Entries by local day; multi-day entries on every day they cover. */
  private readonly byDay = computed(() => {
    const days = new Map<string, CalendarEntry[]>();
    for (const entry of this.entries()) {
      const start = CalendarUtil.startOfDay(entry.start);
      for (let i = 0; i < MAX_DAYS; i++) {
        const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
        if (i > 0 && (!entry.end || day > entry.end)) break;
        const key = CalendarUtil.dayKey(day);
        days.set(key, [...(days.get(key) ?? []), entry]);
      }
    }
    return days;
  });

  readonly weeks = computed<CalendarDay[][]>(() =>
    CalendarUtil.monthGrid(this.month()).map((week) =>
      week.map((date) => {
        const key = CalendarUtil.dayKey(date);
        const entries = this.byDay().get(key) ?? [];
        return {
          date,
          key,
          inMonth: CalendarUtil.sameMonth(date, this.month()),
          today: CalendarUtil.sameDay(date, this.today),
          entries,
          label: `${CalendarUtil.dayLabel(date)}: ${entries.map((entry) => entry.title).join(', ')}`,
        };
      })
    )
  );

  /** The selected day's dates, else the next dates (current month) or the shown month's dates. */
  readonly list = computed(() => {
    const selected = this.selectedDay();
    if (selected) return this.byDay().get(CalendarUtil.dayKey(selected)) ?? [];
    const month = this.month();
    if (CalendarUtil.sameMonth(month, this.today)) {
      return this.entries()
        .filter((entry) => (entry.end ?? CalendarUtil.startOfDay(entry.start)) >= this.today)
        .slice(0, UPCOMING);
    }
    const next = CalendarUtil.addMonths(month, 1);
    return this.entries().filter(
      (entry) => entry.start < next && (entry.end ?? entry.start) >= month
    );
  });

  readonly listTitle = computed(() => {
    const selected = this.selectedDay();
    if (selected) return CalendarUtil.dayLabel(selected);
    return CalendarUtil.sameMonth(this.month(), this.today)
      ? 'Nächste Termine'
      : `Termine im ${this.month().toLocaleDateString('de-AT', { month: 'long' })}`;
  });

  readonly emptyText = computed(() =>
    !this.selectedDay() && CalendarUtil.sameMonth(this.month(), this.today)
      ? 'Keine kommenden Termine'
      : 'Keine Termine in diesem Monat'
  );

  isSelected(day: CalendarDay): boolean {
    const selected = this.selectedDay();
    return !!selected && CalendarUtil.sameDay(selected, day.date);
  }

  changeMonth(count: number) {
    this.month.update((month) => CalendarUtil.addMonths(month, count));
    this.selectedDay.set(null);
  }

  /** A second tap on the selected day goes back to the next dates. */
  toggleDay(day: CalendarDay) {
    this.selectedDay.set(this.isSelected(day) ? null : day.date);
    if (!day.inMonth) this.month.set(CalendarUtil.startOfMonth(day.date));
  }

  open(entry: CalendarEntry) {
    this.dialog.open(CalendarEntryDialogComponent, {
      data: entry,
      panelClass: 'hv-dialog',
      autoFocus: 'dialog',
      ariaLabelledBy: 'calendar-entry-title',
    });
  }

  badgeDay(entry: CalendarEntry): string {
    return String(entry.start.getDate()).padStart(2, '0');
  }

  badgeMonth(entry: CalendarEntry): string {
    return CalendarUtil.shortMonth(entry.start);
  }

  /** "Sa · 18:00 Uhr · Gasthof Napoli", multi-day "Fr · bis 02.09. · Stainz" */
  meta(entry: CalendarEntry): string {
    const time = entry.hasTime
      ? `${entry.start.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`
      : '';
    const end = entry.end
      ? `bis ${entry.end.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}.`
      : '';
    return [CalendarUtil.shortWeekday(entry.start), time, end, entry.location]
      .filter(Boolean)
      .join(' · ');
  }
}
