import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { fixtureSnapshot } from '../../../tournament/testing/snapshot.fixture';
import { AdminSnapshot } from '../../admin.model';
import { AdminTournamentService } from '../../admin-tournament.service';
import { AdminWizardStepsComponent } from './admin-wizard-steps.component';
import { WizardStep } from './wizard-steps';

describe('AdminWizardStepsComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: provideTestDependencies() }));

  const render = async (current: WizardStep, snapshot: AdminSnapshot | null) => {
    const store = TestBed.inject(AdminTournamentService);
    if (snapshot) {
      store.open(snapshot.tournament.id);
      store.snapshot.set(snapshot);
    }
    const fixture = TestBed.createComponent(AdminWizardStepsComponent);
    fixture.componentRef.setInput('current', current);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return [...element.querySelectorAll('li')].map((item) => ({
      text: item.textContent?.replace(/\s+/g, ' ').trim(),
      link: item.querySelector('a')?.getAttribute('href') ?? null,
      current: !!item.querySelector('[aria-current="step"]'),
    }));
  };

  const adminSnapshot = (): AdminSnapshot => {
    const snapshot = fixtureSnapshot();
    return { ...snapshot, teams: snapshot.teams.map((team) => ({ ...team, contact: null })) };
  };

  it('numbers the three steps and links them only once the tournament exists', async () => {
    const steps = await render('basis', null);
    expect(steps.map((step) => step.text)).toEqual(['1 Basisdaten', '2 Format', '3 Wertung']);
    expect(steps.every((step) => step.link === null)).toBe(true);
    expect(steps[0].current).toBe(true);
  });

  it('checks every step of a saved tournament and links them by step', async () => {
    const steps = await render('format', adminSnapshot());
    expect(steps.every((step) => step.text?.includes('(erledigt)'))).toBe(true);
    // The open step keeps its number, the others show a check.
    expect(steps[1].text).toMatch(/^2/);
    expect(steps[0].text?.startsWith('check')).toBe(true);
    expect(steps[2].link).toContain('schritt=wertung');
  });
});
