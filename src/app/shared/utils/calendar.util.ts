/** Month grid and labels of the home page calendar (local dates, weeks from Monday to Sunday). */
export class CalendarUtil {
  /** The weeks shown for the month of `month`, including the days of the neighbouring months that fill them. */
  static monthGrid(month: Date): Date[][] {
    const year = month.getFullYear();
    const index = month.getMonth();
    const offset = (new Date(year, index, 1).getDay() + 6) % 7;
    const days = new Date(year, index + 1, 0).getDate();
    const weeks = Math.ceil((offset + days) / 7);
    return Array.from({ length: weeks }, (_, week) =>
      Array.from({ length: 7 }, (_, day) => new Date(year, index, 1 - offset + week * 7 + day))
    );
  }

  static startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  static startOfMonth(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  /** Midnight `count` days after the day of `date`. */
  static addDays(date: Date, count: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
  }

  static addMonths(month: Date, count: number): Date {
    return new Date(month.getFullYear(), month.getMonth() + count, 1);
  }

  static sameDay(a: Date, b: Date): boolean {
    return CalendarUtil.dayKey(a) === CalendarUtil.dayKey(b);
  }

  static sameMonth(a: Date, b: Date): boolean {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
  }

  /** "2026-11-5": a map key for a local day. */
  static dayKey(date: Date): string {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  }

  /** "Jänner 2027" (Austrian month names). */
  static monthLabel(month: Date): string {
    return month.toLocaleDateString('de-AT', { month: 'long', year: 'numeric' });
  }

  /** "Samstag, 19. Dezember" */
  static dayLabel(day: Date): string {
    return day.toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  /** "JÄN" */
  static shortMonth(date: Date): string {
    return date.toLocaleDateString('de-AT', { month: 'short' }).replace('.', '').toUpperCase();
  }
}
