import {
  StageDraft,
  assumedTeams,
  crossOver,
  durationText,
  eventKey,
  KO_TEMPLATES,
  activeTemplate,
  formatPreview,
  knockoutRounds,
  knockoutSetup,
  modeMatters,
  optionTeams,
  plannedTeams,
  placementOptions,
  playablePlacements,
  realGroupCount,
  slugify,
  startRoundChoices,
  withTemplate,
} from './format-preview';

const groups = (overrides: Partial<StageDraft> = {}): StageDraft => ({
  name: 'Gruppenphase',
  type: 'groups',
  groupCount: 3,
  doubleRoundRobin: false,
  advancePerGroup: 2,
  advanceBest: 2,
  placements: [],
  placementMode: 'bracket',
  ...overrides,
});
const knockout: StageDraft = { ...groups(), name: 'KO-Phase', type: 'knockout', placements: [3] };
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
    const ko = formatPreview([{ ...knockout, placements: [] }], 6, options);
    expect([ko?.matches, ko?.knockoutStart]).toEqual([5, 'Viertelfinale']);
    expect(formatPreview([groups()], 1, options)).toBeNull();
  });

  it('offers the placement games of KO losers and of the teams out after the groups', () => {
    const stages = [groups({ groupCount: 2, advanceBest: 0 }), knockout];
    expect(placementOptions(stages, 1, 8)).toEqual([
      { place: 3, label: 'Spiel um Platz 3', hint: 'Verlierer Halbfinale', blockTeams: 2 },
      { place: 5, label: 'Spiel um Platz 5', hint: '3. der Gruppen', blockTeams: 2 },
      { place: 7, label: 'Spiel um Platz 7', hint: '4. der Gruppen', blockTeams: 2 },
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

  it('counts the selected placement games in both modes', () => {
    const ko = (placements: number[], placementMode: StageDraft['placementMode'] = 'bracket') =>
      formatPreview([{ ...knockout, placements, placementMode }], 8, options)?.matches;
    expect(ko([])).toBe(7);
    expect(ko([3])).toBe(8);
    // Platz 5 only: the 5–8 semi-finals and the game for Platz 5, not the one for Platz 7.
    expect(ko([3, 5])).toBe(11);
    expect(ko([3, 5, 7])).toBe(12);
    expect(ko([7])).toBe(10);
    // Ranked: the quarter-final losers play for Platz 5 and 7 directly.
    expect(ko([3, 5, 7], 'ranked')).toBe(10);
    expect(ko([5], 'ranked')).toBe(8);
    const withGroups = formatPreview(
      [groups({ groupCount: 2, advanceBest: 0 }), { ...knockout, placements: [3, 5, 7] }],
      8,
      options
    );
    expect(withGroups?.matches).toBe(12 + 3 + 1 + 2);
  });

  it('lists the KO rounds with their placement games in play order', () => {
    const ranked = { ...knockout, placements: [3, 5, 7], placementMode: 'ranked' as const };
    expect(knockoutRounds([ranked], 0, 8)).toEqual({
      matches: 10,
      rounds: [
        [{ name: 'Viertelfinale', count: 4 }],
        [
          { name: 'Spiel um Platz 7', count: 1 },
          { name: 'Spiel um Platz 5', count: 1 },
          { name: 'Halbfinale', count: 2 },
        ],
        [
          { name: 'Spiel um Platz 3', count: 1 },
          { name: 'Finale', count: 1 },
        ],
      ],
    });
    expect(modeMatters([ranked], 0, 8)).toBe(true);
    expect(modeMatters([knockout], 0, 8)).toBe(false);
  });

  it('lets the mode matter for any place of a block of more than two teams', () => {
    // Platz 7 alone: the 5–8 placement round first in "bracket", one direct game in "ranked".
    const seventh = { ...knockout, placements: [3, 7], placementMode: 'ranked' as const };
    expect(modeMatters([seventh], 0, 8)).toBe(true);
    const setup = knockoutSetup([seventh], 0, 8);
    expect(setup.modeMatches).toEqual({ bracket: 11, ranked: 9 });
    expect(setup.active).toBeNull();
    // Two groups: the thirds and fourths play each other in either mode.
    const twoGroups = [
      groups({ groupCount: 2, advanceBest: 0 }),
      { ...knockout, placements: [5, 7] },
    ];
    expect(modeMatters(twoGroups, 1, 8)).toBe(false);
  });

  it('keeps only the placement games the stage can play', () => {
    const all = { ...knockout, placements: [3, 5, 7] };
    expect(playablePlacements([all], 0, 8)).toEqual([3, 5, 7]);
    // 4 teams: no quarter-final losers; 7 teams: the third quarter-final loser gets Platz 7 without a game.
    expect(playablePlacements([all], 0, 4)).toEqual([3]);
    expect(playablePlacements([all], 0, 7)).toEqual([3, 5]);
    expect(optionTeams([all], 0)).toBe(8);
    expect(optionTeams([all], 5)).toBe(5);
    // Planned teams win over fewer entered ones, more entered teams over the plan.
    expect(optionTeams([all], 4, 8)).toBe(8);
    expect(optionTeams([all], 0, 12)).toBe(12);
    expect(optionTeams([all], 10, 8)).toBe(10);
    expect(plannedTeams(8)).toBe(8);
    expect([plannedTeams(1), plannedTeams(2.5), plannedTeams(null), plannedTeams(300)]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it('counts the groups a stage really gets', () => {
    expect(realGroupCount([groups({ groupCount: 8 }), knockout], 0, 8)).toBe(4);
    expect(realGroupCount([groups({ groupCount: 3 }), knockout], 0, 12)).toBe(3);
    expect(realGroupCount([knockout], 0, 8)).toBe(0);
  });

  it('offers start rounds after a group stage and applies the templates', () => {
    const stages = [groups({ groupCount: 4, advancePerGroup: 2, advanceBest: 0 }), knockout];
    expect(startRoundChoices(stages, 1, 16)).toEqual([
      {
        teams: 4,
        name: 'Halbfinale',
        advancePerGroup: 1,
        advanceBest: 0,
        rule: 'je Gruppe der Erste',
      },
      { teams: 8, name: 'Viertelfinale', advancePerGroup: 2, advanceBest: 0, rule: 'je Gruppe 2' },
      { teams: 16, name: 'Achtelfinale', advancePerGroup: 4, advanceBest: 0, rule: 'je Gruppe 4' },
    ]);
    expect(startRoundChoices([groups(), knockout], 1, 12)[1].rule).toBe(
      'je Gruppe 2 + 2 beste Dritte'
    );
    expect(startRoundChoices([knockout], 0, 8)).toEqual([]);

    expect(activeTemplate(stages, 1, 16)?.id).toBe('vf-3');
    const ranked = KO_TEMPLATES.find((template) => template.id === 'vf-357-ranked')!;
    const applied = withTemplate(stages, 1, 16, ranked)!;
    expect(applied[1]).toMatchObject({ placements: [3, 5, 7], placementMode: 'ranked' });
    expect(activeTemplate(applied, 1, 16)?.id).toBe('vf-357-ranked');
    const af = KO_TEMPLATES.find((template) => template.id === 'af-3')!;
    const eighth = withTemplate(stages, 1, 16, af)!;
    expect(eighth[0]).toMatchObject({ advancePerGroup: 4, advanceBest: 0 });
    // KO only: a template must fit the number of teams.
    expect(withTemplate([knockout], 0, 8, af)).toBeNull();
    expect(withTemplate([knockout], 0, 6, ranked)).not.toBeNull();
  });

  it('shows the applied template as active in a KO-only tournament with byes', () => {
    const ranked = KO_TEMPLATES.find((template) => template.id === 'vf-357-ranked')!;
    // 6 teams: only two quarter-finals, so their losers play Platz 5 and nobody Platz 7.
    const applied = withTemplate([knockout], 0, 6, ranked)!;
    expect(applied[0]).toMatchObject({ placements: [3, 5], placementMode: 'ranked' });
    expect(activeTemplate(applied, 0, 6)?.id).toBe('vf-357-ranked');
    expect(activeTemplate([knockout], 0, 6)?.id).toBe('vf-3');
  });

  it('offers a Sechzehntelfinale for many teams', () => {
    const sixteenth = KO_TEMPLATES.find((template) => template.id === 'sf-3')!;
    // 8 groups of 5: the first four of each group.
    const eight = [groups({ groupCount: 8 }), knockout];
    expect(withTemplate(eight, 1, 40, sixteenth)![0]).toMatchObject({
      advancePerGroup: 4,
      advanceBest: 0,
    });
    // 12 groups of 4: two of each group and the 8 best thirds.
    const twelve = [groups({ groupCount: 12 }), knockout];
    const start = startRoundChoices(twelve, 1, 48).find((choice) => choice.teams === 32)!;
    expect(start).toMatchObject({ advancePerGroup: 2, advanceBest: 8 });
    expect(start.rule).toBe('je Gruppe 2 + 8 beste Dritte');
    const applied = withTemplate(twelve, 1, 48, sixteenth)!;
    expect(activeTemplate(applied, 1, 48)?.id).toBe('sf-3');
    expect(knockoutRounds(applied, 1, 48).rounds[0]).toEqual([
      expect.objectContaining({ name: 'Sechzehntelfinale', count: 16 }),
    ]);
    // KO only with 24 teams: 8 byes; too few groups for 32 teams: not offered.
    expect(withTemplate([knockout], 0, 24, sixteenth)).not.toBeNull();
    expect(withTemplate([groups({ groupCount: 2 }), knockout], 1, 16, sixteenth)).toBeNull();
  });

  it('chains the teams through two group stages into the KO', () => {
    const stages: StageDraft[] = [
      groups({ groupCount: 2, advancePerGroup: 2, advanceBest: 0 }),
      groups({ name: 'Zwischenrunde', groupCount: 2, advancePerGroup: 1, advanceBest: 0 }),
      { ...knockout, placements: [3] },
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
