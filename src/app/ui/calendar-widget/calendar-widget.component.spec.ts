import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { provideTestDependencies } from '../../../testing/test-providers';
import { CalendarService } from '../../services/calendar.service';
import { CalendarEntry } from '../../shared/calendar';
import { CalendarEntryDialogComponent } from './calendar-entry-dialog.component';
import { CalendarWidgetComponent } from './calendar-widget.component';

describe('CalendarWidgetComponent', () => {
  let fixture: ComponentFixture<CalendarWidgetComponent>;
  let dialog: { open: ReturnType<typeof vi.fn> };

  const entry = (key: string, start: Date, fields: Partial<CalendarEntry> = {}): CalendarEntry => ({
    key,
    type: 'termin',
    title: key,
    start,
    hasTime: false,
    end: null,
    location: null,
    description: null,
    link: null,
    category: null,
    icon: 'event',
    ...fields,
  });

  const ENTRIES = [
    entry('Krampuslauf', new Date(2026, 11, 5, 18), { hasTime: true }),
    entry('Weihnachtsfeier', new Date(2026, 11, 19, 18), { hasTime: true, location: 'Gasthof' }),
    entry('Bocciaturnier', new Date(2027, 0, 9, 12, 30), { hasTime: true }),
    entry('Hallenturnier', new Date(2027, 0, 16)),
    entry('Skitag', new Date(2027, 1, 6)),
    entry('Spiel', new Date(2027, 1, 13)),
    entry('Trainingslager', new Date(2027, 2, 30), { end: new Date(2027, 3, 2) }),
  ];

  const create = async (entries: CalendarEntry[] = ENTRIES) => {
    dialog = { open: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [CalendarWidgetComponent],
      providers: [
        ...provideTestDependencies(),
        { provide: CalendarService, useValue: { getEntries: () => of(entries) } },
        { provide: MatDialog, useValue: dialog },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CalendarWidgetComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent ?? '';
  const dayButtons = () =>
    [...element().querySelectorAll<HTMLButtonElement>('button[aria-pressed]')].map((b) =>
      b.getAttribute('aria-label')
    );
  const titles = () =>
    [...element().querySelectorAll('ul button .font-semibold')].map((e) => e.textContent?.trim());

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 15, 10));
  });

  afterEach(() => vi.useRealTimers());

  it('shows the current month with dots on days with dates and the next dates', async () => {
    await create();
    expect(text()).toContain('Dezember 2026');
    expect(dayButtons()).toEqual([
      'Samstag, 5. Dezember: Krampuslauf',
      'Samstag, 19. Dezember: Weihnachtsfeier',
    ]);
    expect(text()).toContain('Nächste Termine');
    expect(titles()).toEqual(['Weihnachtsfeier', 'Bocciaturnier', 'Hallenturnier', 'Skitag']);
    expect(text()).toContain('Sa · 18:00 Uhr · Gasthof');
  });

  it('navigates between months and lists the shown month', async () => {
    const component = await create();
    component.changeMonth(1);
    fixture.detectChanges();
    expect(text()).toContain('Jänner 2027');
    expect(text()).toContain('Termine im Jänner');
    expect(titles()).toEqual(['Bocciaturnier', 'Hallenturnier']);

    component.changeMonth(4);
    fixture.detectChanges();
    expect(text()).toContain('Mai 2027');
    expect(text()).toContain('Keine Termine in diesem Monat');
  });

  it('marks every day of a multi-day date', async () => {
    const component = await create();
    component.changeMonth(4);
    fixture.detectChanges();
    expect(text()).toContain('April 2027');
    // The month view of April starts on Monday, 29 March.
    expect(dayButtons()).toEqual([
      'Dienstag, 30. März: Trainingslager',
      'Mittwoch, 31. März: Trainingslager',
      'Donnerstag, 1. April: Trainingslager',
      'Freitag, 2. April: Trainingslager',
    ]);
    expect(titles()).toEqual(['Trainingslager']);
  });

  it('shows the end of multi-day dates in the list', async () => {
    await create([entry('Trainingslager', new Date(2026, 11, 18), { end: new Date(2027, 0, 2) })]);
    expect(text()).toContain('Fr · bis 02.01.');
    expect(text()).not.toContain('02.01..');
  });

  it('marks today, also on a day with dates', async () => {
    await create([entry('Training', new Date(2026, 11, 15, 19), { hasTime: true })]);
    const today = element().querySelectorAll('[aria-current="date"]');
    expect(today.length).toBe(1);
    expect(today[0].tagName).toBe('BUTTON');
  });

  it('moves on to the next day at midnight and loads the dates again', async () => {
    vi.useFakeTimers({
      toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    vi.setSystemTime(new Date(2026, 11, 31, 23, 0));
    const getEntries = vi.fn(() => of(ENTRIES));
    dialog = { open: vi.fn() };
    TestBed.configureTestingModule({
      imports: [CalendarWidgetComponent],
      providers: [
        ...provideTestDependencies(),
        { provide: CalendarService, useValue: { getEntries } },
        { provide: MatDialog, useValue: dialog },
      ],
    });
    fixture = TestBed.createComponent(CalendarWidgetComponent);
    fixture.detectChanges();
    expect(text()).toContain('Dezember 2026');

    vi.advanceTimersByTime(60 * 60 * 1000);
    fixture.detectChanges();
    expect(text()).toContain('Jänner 2027');
    expect(element().querySelector('[aria-current="date"]')?.textContent?.trim()).toBe('1');
    expect(getEntries).toHaveBeenCalledTimes(2);
  });

  it('lists only the selected day and goes back on a second tap', async () => {
    await create();
    const day = () =>
      element().querySelector<HTMLButtonElement>('button[aria-label^="Samstag, 5."]')!;
    day().click();
    fixture.detectChanges();
    expect(text()).toContain('Samstag, 5. Dezember');
    expect(titles()).toEqual(['Krampuslauf']);
    expect(day().getAttribute('aria-pressed')).toBe('true');

    day().click();
    fixture.detectChanges();
    expect(text()).toContain('Nächste Termine');
  });

  it('opens the detail dialog of an entry', async () => {
    await create();
    element().querySelector<HTMLButtonElement>('ul button')!.click();
    expect(dialog.open).toHaveBeenCalledWith(
      CalendarEntryDialogComponent,
      expect.objectContaining({ data: ENTRIES[1], panelClass: 'hv-dialog' })
    );
  });

  it('shows the icon of each entry in the list', async () => {
    await create([
      entry('Weihnachtsfeier', new Date(2026, 11, 19, 18), { icon: 'celebration' }),
      entry('Geburtstag Jan', new Date(2026, 11, 26), { type: 'birthday', icon: 'cake' }),
    ]);
    const icons = [...element().querySelectorAll('ul button .material-icons')].map((e) =>
      e.textContent?.trim()
    );
    expect(icons).toEqual(['celebration', 'chevron_right', 'cake', 'chevron_right']);
  });

  it('is hidden without dates', async () => {
    await create([]);
    expect(element().classList).toContain('hidden');
  });
});
