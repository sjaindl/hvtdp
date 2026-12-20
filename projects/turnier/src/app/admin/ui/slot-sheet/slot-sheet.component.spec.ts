import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { fixtureSnapshot } from '../../../tournament/testing/snapshot.fixture';
import { SlotSheetComponent } from './slot-sheet.component';

describe('SlotSheetComponent', () => {
  it('lists teams of other places as taken, but not the current one', async () => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    const fixture = TestBed.createComponent(SlotSheetComponent);
    const teams = fixtureSnapshot().teams;
    fixture.componentRef.setInput('title', 'KO-Platz ändern');
    fixture.componentRef.setInput('byeHint', '…');
    fixture.componentRef.setInput('teams', teams);
    fixture.componentRef.setInput('current', teams[0].id);
    fixture.componentRef.setInput('taken', [teams[0].id, teams[1].id]);
    await fixture.whenStable();

    const options = [...(fixture.nativeElement as HTMLElement).querySelectorAll('option')];
    const option = (name: string) => options.find((entry) => entry.textContent?.includes(name))!;
    expect(option(teams[0].name).disabled).toBe(false);
    expect(option(teams[1].name).disabled).toBe(true);
    expect(option(teams[1].name).textContent).toContain('spielt schon');
    expect(option(teams[2].name).disabled).toBe(false);
  });
});
