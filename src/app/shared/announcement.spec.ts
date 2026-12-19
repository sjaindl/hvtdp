import { nextDateAnnouncement } from './announcement';
import { CalendarEntry } from './calendar';

describe('nextDateAnnouncement', () => {
  const today = new Date(2027, 0, 9);
  const entry = (overrides: Partial<CalendarEntry>): CalendarEntry => ({
    key: 'termin-1',
    type: 'termin',
    title: 'Weihnachtsfeier',
    start: new Date(2027, 0, 9, 12, 30),
    hasTime: true,
    end: null,
    location: 'Stadion Stainz',
    description: null,
    link: null,
    category: null,
    icon: 'event',
    ...overrides,
  });

  it('shows the first date that has not ended yet with time and location', () => {
    const entries = [
      entry({ key: 'past', title: 'Vorbei', start: new Date(2027, 0, 8, 18) }),
      entry({}),
      entry({ key: 'later', title: 'Später', start: new Date(2027, 0, 16) }),
    ];
    expect(nextDateAnnouncement(entries, today)).toBe(
      'Weihnachtsfeier – Samstag, 09.01.2027 – 12:30 Uhr – Stadion Stainz'
    );
  });

  it('keeps a running multi-day date', () => {
    const running = entry({
      title: 'Trainingslager',
      start: new Date(2027, 0, 7),
      hasTime: false,
      end: new Date(2027, 0, 10),
      location: null,
    });
    expect(nextDateAnnouncement([running], today)).toBe('Trainingslager – Donnerstag, 07.01.2027');
  });

  it('keeps the bold part of match titles in one piece', () => {
    const match = entry({ type: 'match', title: 'HV TDP Stainz – SV Gast', location: null });
    expect(nextDateAnnouncement([match], today)).toBe(
      'HV TDP Stainz : SV Gast – Samstag, 09.01.2027 – 12:30 Uhr'
    );
  });

  it('skips birthdays', () => {
    const entries = [
      entry({ type: 'birthday', title: 'Geburtstag Jan Walter', start: new Date(2027, 0, 9) }),
      entry({ key: 'later', title: 'Später', start: new Date(2027, 0, 16), hasTime: false }),
    ];
    expect(nextDateAnnouncement(entries, today)).toBe(
      'Später – Samstag, 16.01.2027 – Stadion Stainz'
    );
    expect(nextDateAnnouncement([entries[0]], today)).toBe('');
  });

  it('is empty without an upcoming date', () => {
    expect(nextDateAnnouncement([], today)).toBe('');
    expect(nextDateAnnouncement([entry({ start: new Date(2027, 0, 8) })], today)).toBe('');
  });
});
