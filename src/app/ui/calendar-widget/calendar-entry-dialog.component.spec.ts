import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideTestDependencies } from '../../../testing/test-providers';
import { CalendarEntry } from '../../shared/calendar';
import { CalendarEntryDialogComponent } from './calendar-entry-dialog.component';

describe('CalendarEntryDialogComponent', () => {
  const create = (entry: Partial<CalendarEntry>) => {
    TestBed.configureTestingModule({
      imports: [CalendarEntryDialogComponent],
      providers: [
        ...provideTestDependencies(),
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            key: 'k',
            type: 'club-event',
            title: 'Bocciaturnier',
            start: new Date(2027, 0, 9, 12, 30),
            hasTime: true,
            end: null,
            location: 'Stockhalle Stainz',
            description: 'Zweierteams',
            link: { route: '/bocciaturnier' },
            category: null,
            icon: 'emoji_events',
            ...entry,
          } satisfies CalendarEntry,
        },
      ],
    });
    const fixture = TestBed.createComponent(CalendarEntryDialogComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('shows the details and links to the page', () => {
    const element = create({});
    expect(element.textContent).toContain('Veranstaltung');
    expect(element.textContent).toContain('Sa, 09.01.2027 · 12:30 Uhr');
    expect(element.textContent).toContain('Stockhalle Stainz');
    expect(element.textContent).toContain('Zweierteams');
    expect(element.querySelector('a.btn-primary')?.getAttribute('href')).toBe('/bocciaturnier');
  });

  it('opens other sites in a new tab and shows the span of multi-day dates', () => {
    const element = create({
      type: 'tournament',
      hasTime: false,
      end: new Date(2027, 0, 10),
      link: { url: 'https://spielplan.hvtdpstainz.at/#/cup' },
    });
    const link = element.querySelector('a.btn-primary')!;
    expect(link.getAttribute('href')).toBe('https://spielplan.hvtdpstainz.at/#/cup');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(element.textContent).toContain('Sa, 09.01.2027 – So, 10.01.2027');
  });

  it('keeps the start time of multi-day dates', () => {
    const element = create({ end: new Date(2027, 0, 10) });
    expect(element.textContent).toContain('Sa, 09.01.2027 · 12:30 Uhr – So, 10.01.2027');
  });

  it('labels unknown types as Termin', () => {
    const element = create({ type: 'training' as CalendarEntry['type'] });
    expect(element.querySelector('.badge-pink')?.textContent).toContain('Termin');
  });

  it('shows the icon and labels birthdays and Ausflüge', () => {
    let element = create({ type: 'birthday', icon: 'cake', link: null });
    expect(element.querySelector('.badge-pink')?.textContent).toBe('cakeGeburtstag');
    TestBed.resetTestingModule();
    element = create({ type: 'termin', category: 'ausflug', icon: 'celebration' });
    expect(element.querySelector('.badge-pink')?.textContent).toBe('celebrationAusflug');
  });

  it('shows no link button without a page', () => {
    const element = create({ type: 'termin', link: null });
    expect(element.querySelector('a.btn-primary')).toBeNull();
    expect(element.textContent).toContain('Schließen');
  });
});
