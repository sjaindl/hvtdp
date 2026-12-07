const TIME_ZONE = 'Europe/Vienna';

/** Date of a timestamp in Vienna: "2027-01-16". */
export function viennaDate(iso: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date(iso));
}

/** Timestamp of a Vienna wall-clock time ("2027-01-16", "11:40" → "2027-01-16T10:40:00.000Z"), DST included. */
export function viennaIso(date: string, time: string) {
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  const guess = Date.UTC(year, month - 1, day, hours, minutes);
  // How far Vienna is ahead of UTC at that moment (1 or 2 hours).
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(guess));
  const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value);
  const local = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute')
  );
  return new Date(guess - (local - guess)).toISOString();
}
