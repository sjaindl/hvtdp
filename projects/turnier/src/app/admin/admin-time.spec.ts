import { today } from '@hvtdp/shared/tournament';
import { viennaIso } from './admin-time';

describe('Vienna time', () => {
  it('turns wall-clock times into timestamps in winter and summer', () => {
    expect(viennaIso('2027-01-16', '11:40')).toBe('2027-01-16T10:40:00.000Z');
    expect(viennaIso('2026-06-27', '10:00')).toBe('2026-06-27T08:00:00.000Z');
  });

  it('reads the Vienna date of a timestamp (shared today())', () => {
    expect(today(new Date('2027-01-15T23:30:00.000Z'))).toBe('2027-01-16');
  });
});
