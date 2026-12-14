import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { Stage } from '../../tournament.model';
import { fixtureSnapshot } from '../../testing/snapshot.fixture';
import { TournamentLiveService } from '../../tournament-live.service';
import { StandingsComponent } from './standings.component';

describe('StandingsComponent with two group stages', () => {
  it('names both stages and lists the places of a second-stage group before it is decided', async () => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    const snapshot = fixtureSnapshot();
    const first = snapshot.stages[0];
    const second: Stage = {
      ...first,
      id: 'zr',
      name: 'Zwischenrunde',
      order: 2,
      groupCount: 1,
      draw: null,
      groups: [
        {
          id: 'gC',
          name: 'Zwischenrunde',
          complete: false,
          rows: [],
          placeholders: ['1. Gruppe A', '1. Gruppe B'],
        },
      ],
    };
    snapshot.stages = [first, second];
    snapshot.matches = snapshot.matches.filter((match) => match.stage === first.id);
    TestBed.inject(TournamentLiveService).snapshot.set(snapshot);

    const fixture = TestBed.createComponent(StandingsComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const headings = [...element.querySelectorAll('h2')].map((h) => h.textContent?.trim());
    expect(headings).toEqual(['Gruppenphase', 'Zwischenrunde']);
    const places = [...element.querySelectorAll('section[aria-label="Zwischenrunde"] ol li')].map(
      (item) => item.textContent?.replace(/\s+/g, ' ').trim()
    );
    expect(places).toEqual(['1 1. Gruppe A', '2 1. Gruppe B']);
    expect(element.textContent).toContain('Weiter in die Zwischenrunde');
  });
});
