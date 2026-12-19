import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  CalendarCategory,
  CalendarEntry,
  CalendarEntryType,
  CalendarLink,
  calendarIcon,
} from '../shared/calendar';
import { toKickoff } from './championship.service';
import { tournamentUrl } from './tournament-link.service';

interface StrapiCalendarEntry {
  key: string;
  type: CalendarEntryType;
  title: string;
  /** "2027-01-09" */
  date: string;
  /** "12:30" */
  time: string | null;
  endDate: string | null;
  location: string | null;
  description: string | null;
  category?: CalendarCategory | null;
  ref: { season?: string | null; slug?: string; link?: string | null };
}

/**
 * The club calendar from Strapi (`GET /api/calendar`, from three months back on): matches, club events, the
 * Hallenturnier, Turnierplaner tournaments, the hand-maintained `termin` entries and players' birthdays, merged and
 * sorted by Strapi.
 * Not cached: every call loads it again, so the widget gets fresh dates and retries after an error. Errors leave
 * the calendar empty, which hides the widget.
 */
@Injectable({ providedIn: 'root' })
export class CalendarService {
  private http = inject(HttpClient);
  private router = inject(Router);

  getEntries(): Observable<CalendarEntry[]> {
    return this.http.get<StrapiCalendarEntry[]>(`${environment.cmsUrl}/api/calendar`).pipe(
      map((entries) =>
        entries.flatMap((entry) => {
          const start = toKickoff(entry.date, entry.time);
          return start ? [this.toEntry(entry, start)] : [];
        })
      ),
      catchError(() => of([]))
    );
  }

  private toEntry(entry: StrapiCalendarEntry, start: Date): CalendarEntry {
    return {
      key: entry.key,
      type: entry.type,
      title: entry.title,
      start,
      hasTime: !!entry.time,
      end: toKickoff(entry.endDate, null),
      location: entry.location,
      description: entry.description,
      link: this.link(entry),
      category: entry.category ?? null,
      icon: calendarIcon(entry.type, entry.category ?? null),
    };
  }

  private link({ type, ref }: StrapiCalendarEntry): CalendarLink | null {
    switch (type) {
      case 'match':
        return { route: ref.season ? ['/championship', ref.season] : '/championship' };
      case 'club-event':
        // Club events have a page only when the site has a route for their slug.
        return ref.slug && this.hasRoute(ref.slug) ? { route: `/${ref.slug}` } : null;
      case 'hallenturnier':
        return { route: '/hallenturnier' };
      case 'tournament':
        return ref.slug ? { url: tournamentUrl(ref.slug) } : null;
      case 'termin': {
        const link = ref.link?.trim() ?? '';
        if (/^https?:\/\//i.test(link)) return { url: link };
        // "//host/…" is another site without a protocol, not a page of this one.
        return link.startsWith('/') && !link.startsWith('//') ? { route: link } : null;
      }
      default:
        // A type Strapi knows but this site doesn't yet.
        return null;
    }
  }

  private hasRoute(path: string): boolean {
    return this.router.config.some((route) => route.path === path);
  }
}
