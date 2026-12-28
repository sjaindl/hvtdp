import {
  allowedResets,
  fileStem,
  formatNumber,
  safeFileName,
  schemeRefusal,
  valuesOf,
} from './numbering';

/** The club's numbers, as the Strapi setup seeds them. */
const CLUB = {
  numberPattern: '{JJJJ}{MM}{TT}{NN}',
  numberReset: 'daily' as const,
  fileNamePattern: '{JJJJ}_{MM}_{TT}_{NN}',
};

describe('numbering', () => {
  it('fills the pattern like Strapi', () => {
    const values = valuesOf('2026-11-06', 1);
    expect(formatNumber(CLUB.numberPattern, values)).toBe('2026110601');
    expect(formatNumber(CLUB.fileNamePattern, values)).toBe('2026_11_06_01');
    expect(formatNumber('RE-{JJ}/{NNN}', valuesOf('2026-03-01', 42))).toBe('RE-26/042');
    expect(formatNumber('{NN}', valuesOf('2026-03-01', 100))).toBe('100');
  });

  it('allows the resets whose date parts the pattern has', () => {
    expect(allowedResets(CLUB.numberPattern)).toEqual(['daily', 'monthly', 'yearly', 'never']);
    expect(allowedResets('RE-{JJJJ}-{NNN}')).toEqual(['yearly', 'never']);
    expect(allowedResets('{NNN}')).toEqual(['never']);
  });

  it('refuses schemes Strapi refuses', () => {
    expect(schemeRefusal(CLUB)).toBeNull();
    expect(schemeRefusal({ ...CLUB, fileNamePattern: null })).toBeNull();
    expect(schemeRefusal({ ...CLUB, numberPattern: '' })).toMatch(/bitte ein Muster/);
    expect(schemeRefusal({ ...CLUB, numberPattern: '{JJJJ}{MM}{TT}' })).toMatch(
      /genau einen Zähler/
    );
    expect(schemeRefusal({ ...CLUB, numberPattern: '{YYYY}{NN}' })).toMatch(
      /unbekannter Platzhalter \{YYYY\}/
    );
    expect(schemeRefusal({ ...CLUB, numberPattern: 'RE {JJJJ}{MM}{TT}{NN}' })).toMatch(
      /erlaubt sind/
    );
    expect(schemeRefusal({ ...CLUB, numberPattern: '{NN}{JJJJ}{MM}{TT}' })).toMatch(
      /nach dem Zähler/
    );
    expect(schemeRefusal({ ...CLUB, numberPattern: 'RE-{JJJJ}-{NNN}' })).toMatch(
      /täglich .* Jahr, Monat und Tag/
    );
    expect(schemeRefusal({ ...CLUB, fileNamePattern: '{JJJJ}_{NN}' })).toMatch(
      /Dateiname: es braucht/
    );
  });

  it('checks the patterns trimmed, as they are saved', () => {
    expect(
      schemeRefusal({
        ...CLUB,
        numberPattern: ' RE-{JJJJ}-{NNN} ',
        numberReset: 'yearly',
        fileNamePattern: null,
      })
    ).toBeNull();
    expect(schemeRefusal({ ...CLUB, fileNamePattern: '  ' })).toBeNull();
  });

  it('names the PDF like Strapi', () => {
    const values = valuesOf('2026-11-06', 1);
    expect(fileStem(CLUB, values)).toBe('2026_11_06_01');
    expect(fileStem({ ...CLUB, fileNamePattern: null }, values)).toBe('2026110601');
    expect(
      fileStem(
        { numberPattern: 'RE/{JJJJ}/{NN}', numberReset: 'yearly', fileNamePattern: null },
        values
      )
    ).toBe('RE_2026_01');
    expect(safeFileName('RE-2024/17')).toBe('RE-2024_17');
  });
});
