import { TournamentStatus, addDays, currentTournament, today } from './tournament';

const entry = (slug: string, status: TournamentStatus, date: string | null) => ({
  slug,
  status,
  date,
});

describe('currentTournament', () => {
  it('prefers the running tournament', () => {
    const list = [
      entry('darts', 'registration', '2027-03-01'),
      entry('halle', 'running', '2027-01-16'),
    ];
    expect(currentTournament(list, '2027-01-16')?.slug).toBe('halle');
  });

  it('otherwise takes the next one that is not finished', () => {
    const list = [
      entry('boccia', 'drawn', '2027-06-01'),
      entry('darts', 'registration', '2027-03-01'),
      entry('alt', 'registration', '2026-03-01'),
      entry('halle', 'finished', '2027-01-16'),
    ];
    expect(currentTournament(list, '2027-01-20')?.slug).toBe('darts');
  });

  it('puts undated tournaments after dated ones', () => {
    const list = [entry('ohne', 'registration', null), entry('darts', 'drawn', '2027-03-01')];
    expect(currentTournament(list, '2027-01-20')?.slug).toBe('darts');
  });

  it('returns null when everything is over', () => {
    expect(currentTournament([entry('halle', 'finished', '2027-01-16')], '2027-01-20')).toBeNull();
  });
});

describe('today and addDays', () => {
  it('uses the Vienna day', () => {
    expect(today(new Date('2027-01-15T23:30:00Z'))).toBe('2027-01-16');
  });

  it('adds days across month ends', () => {
    expect(addDays('2027-03-01', -30)).toBe('2027-01-30');
  });
});
