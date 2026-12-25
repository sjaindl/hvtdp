import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { fixtureSnapshot } from '../../../../tournament/testing/snapshot.fixture';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { Draft, NEW_GROUP_STAGE, NEW_KNOCKOUT_STAGE, clone, emptyDraft } from '../settings-draft';
import { SettingsFormatComponent } from './settings-format.component';

describe('SettingsFormatComponent adding stages', () => {
  it('asks for the kind of stage, and adds KO right away when nothing else can follow', async () => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    const draft = { ...emptyDraft('football', undefined), stages: [clone(NEW_GROUP_STAGE)] };
    const fixture = TestBed.createComponent(SettingsFormatComponent);
    fixture.componentRef.setInput('draft', draft);
    fixture.componentRef.setInput('creating', true);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const addButton = () =>
      [...element.querySelectorAll<HTMLButtonElement>('button')].find((button) =>
        /hinzufügen/.test(button.textContent ?? '')
      )!;

    expect(addButton().textContent).toContain('Stufe hinzufügen');
    addButton().click();
    await fixture.whenStable();
    const dialog = element.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Zwischenrunde (Gruppen)');
    expect(dialog.textContent).toContain('KO-Phase');
    [...dialog.querySelectorAll<HTMLButtonElement>('button')]
      .find((button) => button.textContent?.includes('Zwischenrunde'))!
      .click();
    await fixture.whenStable();
    expect(draft.stages.map((stage) => [stage.type, stage.name])).toEqual([
      ['groups', 'Gruppenphase'],
      ['groups', 'Zwischenrunde'],
    ]);
    expect(element.querySelector('[role="dialog"]')).toBeNull();

    expect(addButton().textContent).toContain('KO-Phase hinzufügen');
    addButton().click();
    await fixture.whenStable();
    expect(element.querySelector('[role="dialog"]')).toBeNull();
    expect(draft.stages.map((stage) => stage.type)).toEqual(['groups', 'groups', 'knockout']);
  });
});

describe('SettingsFormatComponent without stages', () => {
  it('explains the stages in an empty state, and shows it again when the last stage is removed', async () => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    const draft = emptyDraft('football', undefined);
    expect(draft.stages).toEqual([]);
    const fixture = TestBed.createComponent(SettingsFormatComponent);
    fixture.componentRef.setInput('draft', draft);
    fixture.componentRef.setInput('creating', true);
    fixture.componentRef.setInput('errors', { stages: 'Lege mindestens eine Turnierstufe an.' });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const button = (text: string) =>
      [...element.querySelectorAll<HTMLButtonElement>('button')].find((entry) =>
        entry.textContent?.includes(text)
      );

    expect(element.textContent).toContain('Noch keine Turnierstufe');
    expect(element.textContent).toContain('Lege mindestens eine Turnierstufe an.');
    expect(element.textContent).toContain('Lege eine Turnierstufe an, dann steht hier');
    expect(button('Stufe hinzufügen')).toBeUndefined();

    button('KO-Phase')!.click();
    await fixture.whenStable();
    expect(draft.stages.map((stage) => [stage.type, stage.name])).toEqual([
      ['knockout', 'KO-Phase'],
    ]);
    expect(element.textContent).not.toContain('Noch keine Turnierstufe');

    element.querySelector<HTMLButtonElement>('[aria-label="KO-Phase entfernen"]')!.click();
    await fixture.whenStable();
    expect(draft.stages).toEqual([]);
    expect(element.textContent).toContain('Noch keine Turnierstufe');
  });
});

describe('SettingsFormatComponent KO system', () => {
  async function render(draft: Draft) {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    const fixture = TestBed.createComponent(SettingsFormatComponent);
    fixture.componentRef.setInput('draft', draft);
    fixture.componentRef.setInput('creating', true);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }
  const radio = (element: HTMLElement, text: string) =>
    [...element.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((button) =>
      button.textContent?.includes(text)
    )!;

  it('applies a template, lets single placement games be ticked and shows the mode when it matters', async () => {
    const draft = {
      ...emptyDraft('football', undefined),
      stages: [{ ...clone(NEW_GROUP_STAGE), groupCount: 4 }, clone(NEW_KNOCKOUT_STAGE)],
    };
    const { fixture, element } = await render(draft);
    // 16 assumed teams: 4 groups, 2 through each → Viertelfinale.
    expect(element.textContent).toContain('Startrunde');
    expect(element.textContent).toContain('Eigenes System');
    expect(element.textContent).not.toContain('Wie kommen die Verlierer');

    radio(element, 'Platz 5 und 7 direkt').click();
    await fixture.whenStable();
    expect(draft.stages[1]).toMatchObject({ placements: [3, 5, 7], placementMode: 'ranked' });
    expect(radio(element, 'Platz 5 und 7 direkt').getAttribute('aria-checked')).toBe('true');
    expect(element.textContent).toContain('Wie kommen die Verlierer');
    expect(element.textContent).toContain('Ablauf · 10 KO-Spiele');

    radio(element, 'Mit Platzierungsrunde').click();
    await fixture.whenStable();
    expect(draft.stages[1].placementMode).toBe('bracket');
    expect(element.textContent).toContain('Ablauf · 12 KO-Spiele');

    const seventh = [...element.querySelectorAll('label')]
      .find((label) => label.textContent?.includes('Spiel um Platz 7'))!
      .querySelector('input')!;
    seventh.click();
    await fixture.whenStable();
    expect(draft.stages[1].placements).toEqual([3, 5]);
    expect(element.textContent).toContain('Eigenes System');

    radio(element, 'Achtelfinale').click();
    await fixture.whenStable();
    expect(draft.stages[0]).toMatchObject({ advancePerGroup: 4, advanceBest: 0 });
    expect(draft.stages[1].placements).toEqual([3]);
  });

  it('keeps the planned system while teams are missing', async () => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    // 4 teams entered (the fixture), the KO-only Viertelfinale with Platz 5 and 7 planned for 8.
    const snapshot = fixtureSnapshot();
    TestBed.inject(AdminTournamentService).snapshot.set({
      ...snapshot,
      teams: snapshot.teams.map((team) => ({ ...team, contact: null })),
    });
    const draft: Draft = {
      ...emptyDraft('football', undefined),
      plannedTeams: 8,
      stages: [{ ...clone(NEW_KNOCKOUT_STAGE), placements: [3, 5, 7], placementMode: 'ranked' }],
    };
    const fixture = TestBed.createComponent(SettingsFormatComponent);
    fixture.componentRef.setInput('draft', draft);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(radio(element, 'Platz 5 und 7 direkt').getAttribute('aria-checked')).toBe('true');
    expect(element.querySelector('[data-testid=teams-missing]')?.textContent).toContain(
      'Geplant für 8 Teams – 4 eingetragen, es fehlen noch 4.'
    );

    // Without a plan the entered teams decide: only a Halbfinale.
    draft.plannedTeams = null;
    fixture.componentRef.setInput('draft', { ...draft });
    await fixture.whenStable();
    expect(element.querySelector('[data-testid=teams-missing]')).toBeNull();
    expect(radio(element, 'Platz 5 und 7 direkt')).toBeUndefined();
    expect(element.textContent).toContain('Leer: richtet sich nach den 4 eingetragenen Teams.');
  });
});
