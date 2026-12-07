/** Shared by the club site (tournament links) and the Turnierplaner. */
export type TournamentStatus = 'draft' | 'registration' | 'drawn' | 'running' | 'finished';

/** What `currentTournament` needs of a tournament; `date` is a Vienna day like "2027-01-16". */
export interface TournamentDay {
  status: TournamentStatus;
  date: string | null;
}

/** Today in Vienna as "2027-01-16". */
export const today = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna' }).format(now);

/** The day `days` after (or before, if negative) a day like "2027-01-16". */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * The current tournament: the running one, else the next one that is not finished yet (undated ones last;
 * past ones that were never finished are skipped), else none.
 */
export function currentTournament<T extends TournamentDay>(list: T[], day = today()): T | null {
  const running = list.find((entry) => entry.status === 'running');
  if (running) return running;
  const open = list
    .filter((entry) => entry.status !== 'finished' && (!entry.date || entry.date >= day))
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));
  return open[0] ?? null;
}
