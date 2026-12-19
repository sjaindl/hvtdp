import { CalendarEntry } from './calendar';
import { CalendarUtil } from './utils/calendar.util';
import { DateUtil } from './utils/date.util';

/** Single type `announcement` in Strapi: the bar below the header on the home page. */
export interface Announcement {
  text: string | null;
  active: boolean;
}

/**
 * The announcement shown when none is active in Strapi: the next calendar date that hasn't ended yet, as
 * "Title – Samstag, 09.01.2027 – 12:30 Uhr – Location" (time and location only when known). Empty without one.
 * Birthdays only show in the calendar.
 */
export function nextDateAnnouncement(entries: CalendarEntry[], today: Date): string {
  const entry = entries.find(
    (entry) =>
      entry.type !== 'birthday' && (entry.end ?? CalendarUtil.startOfDay(entry.start)) >= today
  );
  if (!entry) return '';
  const weekday = entry.start.toLocaleDateString('de-AT', { weekday: 'long' });
  return [
    // The bar shows the part before the first " – " bold, so match titles ("Heim – Gast") must not contain it.
    entry.title.replaceAll(' – ', ' : '),
    `${weekday}, ${DateUtil.formatDate(entry.start)}`,
    entry.hasTime ? DateUtil.time(entry.start) : '',
    entry.location?.trim() ?? '',
  ]
    .filter(Boolean)
    .join(' – ');
}
