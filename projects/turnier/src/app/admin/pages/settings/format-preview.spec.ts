import {
  StageDraft,
  assumedTeams,
  crossOver,
  durationText,
  eventKey,
  formatPreview,
  placementOptions,
  slugify,
} from './format-preview';

const groups = (overrides: Partial<StageDraft> = {}): StageDraft => ({
  name: 'Gruppenphase',
  type: 'groups',
  groupCount: 3,
  doubleRoundRobin: false,
  advancePerGroup: 2,
  advanceBest: 2,
  placeUntil: 0,
  ...overrides,
});
const knockout: StageDraft = { ...groups(), name: 'KO-Phase', type: 'knockout', placeUntil: 4 };
const options = { fields: 2, matchMinutes: 10, breakMinutes: 2 };

describe('format preview', () => {
  it('counts group and KO matches and the playing time', () => {
    expect(formatPreview([groups(), knockout], 12, options)).toEqual({
      matches: 26,
      groupSize: '4',
      groupSizes: ['4', null],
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
    const ko = formatPreview([{ ...knockout, placeUntil: 0 }], 6, options);
    expect([ko?.matches, ko?.knockoutStart]).toEqual([5, 'Viertelfinale']);
    expect(formatPreview([groups()], 1, options)).toBeNull();
  });

  it('offers the placement games of KO losers and of the teams out after the groups', () => {
    const stages = [groups({ groupCount: 2, advanceBest: 0 }), knockout];
    expect(placementOptions(stages, 1, 8)).toEqual([
      { place: 3, label: 'Spiel um Platz 3', hint: 'Verlierer Halbfinale' },
      { place: 5, label: 'Spiel um Platz 5', hint: '3. der Gruppen' },
      { place: 7, label: 'Spiel um Platz 7', hint: '4. der Gruppen' },
    ]);
    // With "best thirds" the eliminated ranks are split: only the KO losers play on.
    expect(placementOptions([groups(), knockout], 1, 12).map((option) => option.place)).toEqual([
      3, 5, 7,
    ]);
    expect(placementOptions([knockout], 0, 8).map((option) => option.hint)).toEqual([
      'Verlierer Halbfinale',
      'Verlierer Viertelfinale',
      'Verlierer Viertelfinale',
    ]);
    expect(assumedTeams(stages)).toBe(8);
    expect(assumedTeams([knockout])).toBe(8);
  });

  it('counts the placement games down to the chosen place', () => {
    const ko = (placeUntil: number) =>
      formatPreview([{ ...knockout, placeUntil }], 8, options)?.matches;
    expect(ko(0)).toBe(7);
    expect(ko(4)).toBe(8);
    // Up to Platz 6: the 5–8 semi-finals and the game for Platz 5, not the one for Platz 7.
    expect(ko(6)).toBe(11);
    expect(ko(8)).toBe(12);
    const withGroups = formatPreview(
      [groups({ groupCount: 2, advanceBest: 0 }), { ...knockout, placeUntil: 8 }],
      8,
      options
    );
    expect(withGroups?.matches).toBe(12 + 3 + 1 + 2);
  });

  it('chains the teams through two group stages into the KO', () => {
    const stages: StageDraft[] = [
      groups({ groupCount: 2, advancePerGroup: 2, advanceBest: 0 }),
      groups({ name: 'Zwischenrunde', groupCount: 2, advancePerGroup: 1, advanceBest: 0 }),
      { ...knockout, placeUntil: 4 },
    ];
    const preview = formatPreview(stages, 8, options);
    // 2 × 6 group matches, 2 × 1 in the second stage, final and Platz 3.
    expect(preview?.matches).toBe(12 + 2 + 2);
    expect(preview?.groupSizes).toEqual(['4', '2', null]);
    expect(preview?.knockoutStart).toBe('Finale');
    expect(crossOver(stages, 1, 8)).toEqual([
      { name: 'Gruppe C', places: ['1. Gruppe A', '2. Gruppe B'] },
      { name: 'Gruppe D', places: ['1. Gruppe B', '2. Gruppe A'] },
    ]);
    expect(crossOver(stages, 0, 8)).toEqual([]);
  });

  it('keeps teams of one group apart in the second stage where possible', () => {
    const stages: StageDraft[] = [
      groups({ groupCount: 3, advancePerGroup: 2, advanceBest: 0 }),
      groups({ name: 'Zwischenrunde', groupCount: 2 }),
    ];
    for (const group of crossOver(stages, 1, 12)) {
      const letters = group.places.map((place) => place.slice(-1));
      expect(new Set(letters).size).toBe(letters.length);
    }
  });

  it('writes durations, slugs and event keys', () => {
    expect(durationText(154)).toBe('2 h 34 min');
    expect(durationText(45)).toBe('45 min');
    expect(slugify('Größtes Hallenturnier 2027!')).toBe('groesstes-hallenturnier-2027');
    expect(eventKey('Gelbe Karte', [])).toBe('gelbeKarte');
    expect(eventKey('Tor', ['tor'])).toBe('tor2');
  });
});
