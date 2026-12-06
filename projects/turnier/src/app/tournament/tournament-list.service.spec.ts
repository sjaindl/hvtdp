import { TournamentSummary } from './tournament.model';
import { currentTournament } from './tournament-list.service';

const entry = (
  slug: string,
  status: TournamentSummary['status'],
  date: string | null
): TournamentSummary => ({
  documentId: slug,
  slug,
  name: slug,
  sport: 'football',
  status,
  date,
  venue: null,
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

  it('returns null when everything is over', () => {
    expect(currentTournament([entry('halle', 'finished', '2027-01-16')], '2027-01-20')).toBeNull();
  });
});
