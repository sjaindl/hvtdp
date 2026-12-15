import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { DEFAULT_STAGES, clone, emptyDraft } from '../settings-draft';
import { SettingsFormatComponent } from './settings-format.component';

describe('SettingsFormatComponent adding stages', () => {
  it('asks for the kind of stage, and adds KO right away when nothing else can follow', async () => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    const draft = { ...emptyDraft('football', undefined), stages: [clone(DEFAULT_STAGES[0])] };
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
