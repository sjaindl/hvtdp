/** Where an entry comes from in Strapi (`GET /api/calendar`). */
export type CalendarEntryType =
  'match' | 'club-event' | 'hallenturnier' | 'tournament' | 'termin' | 'birthday';

/** Set by Strapi for `Event` matches (e.g. the Entenrennen) and termine of the category "Ausflug". */
export type CalendarCategory = 'event' | 'ausflug';

/** A page of this site (router path or commands) or another site (Turnierplaner, external links). */
export type CalendarLink = { route: string | string[] } | { url: string };

/** A date of the club calendar on the home page. */
export interface CalendarEntry {
  key: string;
  type: CalendarEntryType;
  title: string;
  /** Local date (midnight when `hasTime` is false). */
  start: Date;
  hasTime: boolean;
  /** Last day of a multi-day entry. */
  end: Date | null;
  location: string | null;
  description: string | null;
  link: CalendarLink | null;
  category: CalendarCategory | null;
  /** Material icon of the entry's kind, see `calendarIcon`. */
  icon: string;
}

/** Ball for matches, trophy for tournaments, cake for birthdays, party popper for Ausflüge, else a calendar. */
export function calendarIcon(type: CalendarEntryType, category: CalendarCategory | null): string {
  switch (type) {
    case 'match':
      return category === 'event' ? 'event' : 'sports_soccer';
    case 'club-event':
    case 'hallenturnier':
    case 'tournament':
      return 'emoji_events';
    case 'birthday':
      return 'cake';
    case 'termin':
      return category === 'ausflug' ? 'celebration' : 'event';
    default:
      return 'event';
  }
}
