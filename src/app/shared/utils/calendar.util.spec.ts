import { CalendarUtil } from './calendar.util';

describe('CalendarUtil', () => {
  const days = (weeks: Date[][]) => weeks.map((week) => week.map((day) => day.getDate()));

  it('starts the weeks on Monday and fills them with the neighbouring months', () => {
    // December 2026 starts on a Tuesday.
    const weeks = CalendarUtil.monthGrid(new Date(2026, 11, 15));
    expect(days(weeks)).toEqual([
      [30, 1, 2, 3, 4, 5, 6],
      [7, 8, 9, 10, 11, 12, 13],
      [14, 15, 16, 17, 18, 19, 20],
      [21, 22, 23, 24, 25, 26, 27],
      [28, 29, 30, 31, 1, 2, 3],
    ]);
    expect(weeks[0][0]).toEqual(new Date(2026, 10, 30));
    expect(weeks[4][6]).toEqual(new Date(2027, 0, 3));
  });

  it('shows six weeks when a long month starts on Sunday', () => {
    // August 2027 starts on a Sunday.
    const weeks = CalendarUtil.monthGrid(new Date(2027, 7, 1));
    expect(weeks.length).toBe(6);
    expect(weeks[0][6]).toEqual(new Date(2027, 7, 1));
    expect(weeks[5][1]).toEqual(new Date(2027, 7, 31));
  });

  it('fits February of a leap year that starts on Monday into five weeks', () => {
    const weeks = CalendarUtil.monthGrid(new Date(2044, 1, 1));
    expect(weeks.length).toBe(5);
    expect(weeks[0][0]).toEqual(new Date(2044, 1, 1));
    expect(weeks[4][0]).toEqual(new Date(2044, 1, 29));
  });

  it('uses Austrian month names', () => {
    expect(CalendarUtil.monthLabel(new Date(2027, 0, 1))).toBe('Jänner 2027');
    expect(CalendarUtil.shortMonth(new Date(2027, 0, 9))).toBe('JÄN');
    expect(CalendarUtil.dayLabel(new Date(2026, 11, 19))).toBe('Samstag, 19. Dezember');
    expect(CalendarUtil.shortWeekday(new Date(2026, 11, 19))).toBe('Sa');
  });

  it('compares local days and months', () => {
    expect(CalendarUtil.sameDay(new Date(2026, 11, 19, 8), new Date(2026, 11, 19, 20))).toBe(true);
    expect(CalendarUtil.sameDay(new Date(2026, 11, 19), new Date(2026, 11, 20))).toBe(false);
    expect(CalendarUtil.addMonths(new Date(2026, 11, 1), 1)).toEqual(new Date(2027, 0, 1));
  });
});
