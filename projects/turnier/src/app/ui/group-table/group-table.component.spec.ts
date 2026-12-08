import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { fixtureSnapshot } from '../../tournament/testing/snapshot.fixture';
import { TournamentLiveService } from '../../tournament/tournament-live.service';
import { GroupTableComponent } from './group-table.component';

describe('GroupTableComponent', () => {
  async function render(snapshot = fixtureSnapshot()) {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    TestBed.inject(TournamentLiveService).snapshot.set(snapshot);
    const fixture = TestBed.createComponent(GroupTableComponent);
    fixture.componentRef.setInput('rows', snapshot.stages[0].groups[0].rows);
    fixture.componentRef.setInput('qualify', 1);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists the teams with points and marks the qualifying places', async () => {
    const element = await render();
    const headers = [...element.querySelectorAll('thead th')].map((th) => th.textContent?.trim());
    expect(headers).toEqual(['#', 'Team', 'Sp', 'S', 'U', 'N', 'Tore', 'Diff', 'Pkt']);
    expect(element.querySelector('tbody tr')?.textContent).toContain('HV TDP Stainz');
    expect(element.querySelectorAll('tbody [aria-label="kommt weiter"]').length).toBe(1);
    expect(element.querySelector('ol li')?.textContent).toContain('1 Sp · 1 S · 0 U · 0 N · 2:1');
  });

  it('drops the draw column and adds legs in darts', async () => {
    const element = await render(
      fixtureSnapshot({
        sport: 'darts',
        scoring: {
          pointsWin: 2,
          pointsDraw: 1,
          pointsLoss: 0,
          drawsAllowed: false,
          scoreUnit: 'Sätze',
          setsMode: true,
        },
      })
    );
    const headers = [...element.querySelectorAll('thead th')].map((th) => th.textContent?.trim());
    expect(headers).toEqual(['#', 'Team', 'Sp', 'S', 'N', 'Sätze', 'Legs', 'Diff', 'Pkt']);
    expect(element.querySelector('ol li')?.textContent).toContain(
      '1 Sp · 1 S · 0 N · Sätze 2:1 · Legs 0:0'
    );
  });
});
