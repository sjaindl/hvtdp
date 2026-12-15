/** Where an entry comes from in Strapi (`GET /api/calendar`). */
export type CalendarEntryType = 'match' | 'club-event' | 'hallenturnier' | 'tournament' | 'termin';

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
}
