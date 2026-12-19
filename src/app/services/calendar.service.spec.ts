import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { provideTestDependencies } from '../../testing/test-providers';
import { CalendarService } from './calendar.service';

describe('CalendarService', () => {
  let service: CalendarService;
  let http: HttpTestingController;

  const entry = (fields: Record<string, unknown>) => ({
    key: 'k',
    title: 'Titel',
    date: '2027-01-09',
    time: null,
    endDate: null,
    location: null,
    description: null,
    ref: {},
    ...fields,
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ...provideTestDependencies(),
        provideRouter([{ path: 'bocciaturnier', children: [] }]),
      ],
    });
    service = TestBed.inject(CalendarService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const load = async (body: unknown[]) => {
    const entries = firstValueFrom(service.getEntries());
    http.expectOne(`${environment.cmsUrl}/api/calendar`).flush(body);
    return entries;
  };

  it('maps dates and times to local dates', async () => {
    const [timed, allDay] = await load([
      entry({ key: 'a', type: 'termin', time: '18:00', date: '2026-12-19' }),
      entry({
        key: 'b',
        type: 'termin',
        date: '2026-08-30',
        endDate: '2026-09-02',
        location: 'Seckau',
      }),
    ]);
    expect(timed.start).toEqual(new Date(2026, 11, 19, 18, 0));
    expect(timed.hasTime).toBe(true);
    expect(timed.end).toBeNull();
    expect(allDay.start).toEqual(new Date(2026, 7, 30));
    expect(allDay.hasTime).toBe(false);
    expect(allDay.end).toEqual(new Date(2026, 8, 2));
    expect(allDay.location).toBe('Seckau');
  });

  it('links every type to its page', async () => {
    const entries = await load([
      entry({ type: 'match', ref: { season: '2026-2027' } }),
      entry({ type: 'match', ref: { season: '2026/27' } }),
      entry({ type: 'club-event', ref: { slug: 'bocciaturnier' } }),
      entry({ type: 'club-event', ref: { slug: 'ohne-seite' } }),
      entry({ type: 'hallenturnier' }),
      entry({ type: 'tournament', ref: { slug: 'kicker-cup' } }),
      entry({ type: 'termin', ref: { link: '/membership' } }),
      entry({ type: 'termin', ref: { link: 'https://example.org/fest' } }),
      entry({ type: 'termin', ref: { link: 'HTTPS://example.org/fest' } }),
      entry({ type: 'termin', ref: { link: '//example.org/fest' } }),
      entry({ type: 'termin', ref: { link: null } }),
      entry({ type: 'training', ref: { link: '/membership' } }),
    ]);
    expect(entries.map((e) => e.link)).toEqual([
      { route: ['/championship', '2026-2027'] },
      { route: ['/championship', '2026/27'] },
      { route: '/bocciaturnier' },
      null,
      { route: '/hallenturnier' },
      { url: `${environment.turnierUrl}/#/kicker-cup` },
      { route: '/membership' },
      { url: 'https://example.org/fest' },
      { url: 'HTTPS://example.org/fest' },
      null,
      null,
      null,
    ]);
  });

  it('picks an icon per type and category', async () => {
    const entries = await load([
      entry({ type: 'match' }),
      entry({ type: 'match', category: 'event' }),
      entry({ type: 'club-event' }),
      entry({ type: 'hallenturnier' }),
      entry({ type: 'tournament' }),
      entry({ type: 'birthday' }),
      entry({ type: 'termin', category: 'ausflug' }),
      entry({ type: 'termin' }),
      entry({ type: 'training' }),
    ]);
    expect(entries.map((e) => e.icon)).toEqual([
      'sports_soccer',
      'event',
      'emoji_events',
      'emoji_events',
      'emoji_events',
      'cake',
      'celebration',
      'event',
      'event',
    ]);
    expect(entries[5].link).toBeNull();
    expect(entries[6].category).toBe('ausflug');
  });

  it('returns an empty calendar when the request fails and loads again on the next call', async () => {
    const entries = firstValueFrom(service.getEntries());
    http
      .expectOne(`${environment.cmsUrl}/api/calendar`)
      .flush('error', { status: 500, statusText: 'Server Error' });
    expect(await entries).toEqual([]);

    expect(await load([entry({ type: 'termin' })])).toHaveLength(1);
  });
});
