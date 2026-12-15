import { DateUtil } from './date.util';

describe('DateUtil', () => {
  it('formats weekday, day and time in German', () => {
    const date = new Date(2026, 8, 2, 18, 5);
    expect(DateUtil.formatDate(date)).toBe('02.09.2026');
    expect(DateUtil.shortWeekday(date)).toBe('Mi');
    expect(DateUtil.dayMonth(date)).toBe('02.09.');
    expect(DateUtil.time(date)).toBe('18:05 Uhr');
  });
});
