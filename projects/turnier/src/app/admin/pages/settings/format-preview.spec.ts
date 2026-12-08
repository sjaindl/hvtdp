import { StageDraft, durationText, eventKey, formatPreview, slugify } from './format-preview';

const groups = (overrides: Partial<StageDraft> = {}): StageDraft => ({
  name: 'Gruppenphase',
  type: 'groups',
  groupCount: 3,
  doubleRoundRobin: false,
  advancePerGroup: 2,
  advanceBest: 2,
  thirdPlace: false,
  ...overrides,
});
const knockout: StageDraft = { ...groups(), name: 'KO-Phase', type: 'knockout', thirdPlace: true };
const options = { fields: 2, matchMinutes: 10, breakMinutes: 2 };

describe('format preview', () => {
  it('counts group and KO matches and the playing time', () => {
    expect(formatPreview([groups(), knockout], 12, options)).toEqual({
      matches: 26,
      groupSize: '4',
      knockoutTeams: 8,
      knockoutStart: 'Viertelfinale',
      minutes: 13 * 10 + 12 * 2,
    });
  });

  it('handles uneven groups, return matches and a KO-only tournament', () => {
    expect(formatPreview([groups()], 10, options)?.groupSize).toBe('3–4');
    expect(
      formatPreview([groups({ groupCount: 1, doubleRoundRobin: true })], 4, options)?.matches
    ).toBe(12);
    const ko = formatPreview([{ ...knockout, thirdPlace: false }], 6, options);
    expect([ko?.matches, ko?.knockoutStart]).toEqual([5, 'Viertelfinale']);
    expect(formatPreview([groups()], 1, options)).toBeNull();
  });

  it('writes durations, slugs and event keys', () => {
    expect(durationText(154)).toBe('2 h 34 min');
    expect(durationText(45)).toBe('45 min');
    expect(slugify('Größtes Hallenturnier 2027!')).toBe('groesstes-hallenturnier-2027');
    expect(eventKey('Gelbe Karte', [])).toBe('gelbeKarte');
    expect(eventKey('Tor', ['tor'])).toBe('tor2');
  });
});
