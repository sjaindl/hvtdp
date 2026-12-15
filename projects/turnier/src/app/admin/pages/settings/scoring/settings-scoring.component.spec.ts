import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { Sport } from '../../../../tournament/tournament.model';
import { Presets, SportPreset } from '../../../admin.model';
import { AdminAuthService } from '../../../auth/admin-auth.service';
import { Draft, emptyDraft } from '../settings-draft';
import { SettingsScoringComponent } from './settings-scoring.component';

const FOOTBALL: SportPreset = {
  scoring: {
    pointsWin: 3,
    pointsDraw: 1,
    pointsLoss: 0,
    drawsAllowed: true,
    scoreUnit: 'Tore',
    setsMode: false,
  },
  tiebreakers: ['diff', 'scored'],
  eventTypes: [
    {
      key: 'goal',
      label: 'Tor',
      icon: 'sports_soccer',
      color: null,
      effect: 'goal',
      stat: 'Torschützen',
      penaltyPoints: 0,
    },
    {
      key: 'yellow',
      label: 'Gelbe Karte',
      icon: 'style',
      color: null,
      effect: 'none',
      stat: 'Karten',
      penaltyPoints: 1,
    },
    {
      key: 'blue',
      label: 'Blaue Karte',
      icon: 'crop_portrait',
      color: null,
      effect: 'none',
      stat: 'Karten',
      penaltyPoints: 2,
    },
  ],
};

const DARTS: SportPreset = {
  scoring: { ...FOOTBALL.scoring, drawsAllowed: false, scoreUnit: 'Sätze', setsMode: true },
  tiebreakers: ['diff', 'legs'],
  eventTypes: [],
};

describe('SettingsScoringComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    TestBed.inject(AdminAuthService).presets.set({
      presets: { football: FOOTBALL, darts: DARTS } as Presets['presets'],
      tiebreakers: ['diff', 'scored', 'headToHead', 'wins', 'legs', 'fairPlay', 'lots'],
    });
  });

  const render = async (sport: Sport, change?: (draft: Draft) => void) => {
    const auth = TestBed.inject(AdminAuthService);
    const draft = emptyDraft(sport, auth.presets()!.presets[sport]);
    change?.(draft);
    const fixture = TestBed.createComponent(SettingsScoringComponent);
    fixture.componentRef.setInput('draft', draft);
    fixture.componentRef.setInput('creating', true);
    await fixture.whenStable();
    return { fixture, draft, element: fixture.nativeElement as HTMLElement };
  };

  const options = (element: HTMLElement, label: string) =>
    [...element.querySelectorAll<HTMLOptionElement>(`select[aria-label="${label}"] option`)].map(
      (option) => option.textContent?.trim()
    );

  it('shows no sets or unit choice for football and calls the goals scored "Geschossene Tore"', async () => {
    const { element } = await render('football');
    expect(element.textContent).not.toContain('Sätze & Legs');
    expect(element.querySelector('#s-unit')).toBeNull();
    expect(element.textContent).toContain('Geschossene Tore');
    expect(options(element, 'Kriterium hinzufügen')).not.toContain('Legdifferenz');
    expect(options(element, 'Kriterium hinzufügen')).toContain('Fair Play');
  });

  it('offers sets and legs for darts', async () => {
    const { element } = await render('darts');
    expect(element.textContent).toContain('Sätze & Legs');
    expect(options(element, 'Kriterium hinzufügen')).not.toContain('Fair Play');
  });

  it('hides the fixed effect and points of a goal', async () => {
    const { fixture, element } = await render('football');
    element.querySelector<HTMLButtonElement>('button[aria-label="Tor bearbeiten"]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('#type-effect-0')).toBeNull();
    expect(element.querySelector('#type-penalty-0')).toBeNull();
  });

  it('adds a template type the tournament is missing', async () => {
    const { fixture, draft, element } = await render('football', (draft) =>
      draft.eventTypes.splice(2, 1)
    );
    expect(options(element, 'Typ hinzufügen')).toEqual([
      'Typ hinzufügen …',
      'Blaue Karte',
      'Eigener Typ',
    ]);
    const picker = element.querySelector<HTMLSelectElement>('select[aria-label="Typ hinzufügen"]')!;
    picker.value = 'blue';
    picker.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(draft.eventTypes.map((type) => type.key)).toEqual(['goal', 'yellow', 'blue']);
  });

  it('picks the statistic list of a type from the existing lists or a new one', async () => {
    const { fixture, draft, element } = await render('football');
    element
      .querySelector<HTMLButtonElement>('button[aria-label="Gelbe Karte bearbeiten"]')!
      .click();
    await fixture.whenStable();
    const picker = element.querySelector<HTMLSelectElement>('#type-stat-1')!;
    expect([...picker.options].map((option) => option.textContent?.trim())).toEqual([
      'Keine',
      'Torschützen',
      'Karten',
      'Neue Liste …',
    ]);
    expect(picker.value).toBe('Karten');

    picker.value = '_new';
    picker.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    const name = element.querySelector<HTMLInputElement>('#type-stat-new-1')!;
    expect(document.activeElement).toBe(name);
    name.value = 'Verwarnungen';
    name.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(draft.eventTypes[1].stat).toBe('Verwarnungen');

    picker.value = '';
    picker.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(draft.eventTypes[1].stat).toBeNull();
    expect(element.querySelector('#type-stat-new-1')).toBeNull();
  });
});
