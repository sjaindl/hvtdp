import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { Match } from '../../tournament/tournament.model';
import { fixtureMatch, fixtureSnapshot } from '../../tournament/testing/snapshot.fixture';
import { TournamentLiveService } from '../../tournament/tournament-live.service';
import { BracketComponent } from './bracket.component';

const ko = (key: string, round: number, roundName: string, place: number | null, slot = 1): Match =>
  fixtureMatch({
    id: key,
    key,
    stage: 'ko',
    group: null,
    round,
    slot,
    place,
    roundName,
    label: roundName,
  });

describe('BracketComponent', () => {
  async function render(matches: Match[]) {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    const snapshot = fixtureSnapshot();
    snapshot.matches = matches;
    TestBed.inject(TournamentLiveService).snapshot.set(snapshot);
    const fixture = TestBed.createComponent(BracketComponent);
    fixture.componentRef.setInput(
      'stage',
      snapshot.stages.find((stage) => stage.id === 'ko')
    );
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const headings = (element: Element | null) =>
    [...(element?.querySelectorAll('h3, h4') ?? [])].map((heading) => heading.textContent?.trim());

  it('shows Platz 3 below the final and the other placement games in their own section', async () => {
    const element = await render([
      ko('KO-1-1', 1, 'Halbfinale', null),
      ko('KO-1-2', 1, 'Halbfinale', null, 2),
      ko('KO-P7', 1, 'Spiel um Platz 7', 7),
      ko('KO-P5', 1, 'Spiel um Platz 5', 5),
      ko('KO-P3', 2, 'Spiel um Platz 3', 3),
      ko('KO-2-1', 2, 'Finale', null),
    ]);
    const list = element.querySelector('.lg\\:hidden');
    expect(headings(list)).toEqual(['Halbfinale', 'Finale', 'Spiel um Platz 3']);
    expect(headings(element.querySelector('section[aria-labelledby="placements-title"]'))).toEqual([
      'Platzierungsspiele',
      'Spiel um Platz 5',
      'Spiel um Platz 7',
    ]);
  });

  it('shows a walkover as decided without a score', async () => {
    const element = await render([
      fixtureMatch({
        ...ko('KO-1-1', 1, 'Finale', null),
        home: { team: null, label: 'Freilos', bye: true },
        walkover: 'away',
      }),
    ]);
    const list = element.querySelector('.lg\\:hidden')!;
    expect(list.textContent).toContain('kampflos weiter');
    expect(list.querySelector('span.font-bold')?.textContent?.trim()).toBe('SG Stallhofen');
  });

  it('still finds the third-place match of older plans by its slot', async () => {
    const element = await render([
      ko('KO-1-1', 1, 'Halbfinale', null),
      ko('KO-1-2', 1, 'Halbfinale', null, 2),
      ko('KO-P3', 2, 'Spiel um Platz 3', null, 0),
      ko('KO-2-1', 2, 'Finale', null),
    ]);
    expect(headings(element.querySelector('.lg\\:hidden'))).toEqual([
      'Halbfinale',
      'Finale',
      'Spiel um Platz 3',
    ]);
    expect(element.querySelector('section[aria-labelledby="placements-title"]')).toBeNull();
  });
});
