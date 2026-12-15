import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { fixtureSnapshot } from '../../tournament/testing/snapshot.fixture';
import { Match } from '../../tournament/tournament.model';
import { TournamentLiveService } from '../../tournament/tournament-live.service';
import { MatchCardComponent } from './match-card.component';

describe('MatchCardComponent', () => {
  const snapshot = fixtureSnapshot();

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    TestBed.inject(TournamentLiveService).snapshot.set(snapshot);
  });

  async function render(match: Match) {
    const fixture = TestBed.createComponent(MatchCardComponent);
    fixture.componentRef.setInput('match', match);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows a finished match with the loser greyed out and the goals', async () => {
    const element = await render(snapshot.matches[0]);
    expect(element.textContent).toContain('Gruppe A · Feld 1');
    expect(element.textContent).toContain('Beendet');
    expect(element.textContent).toContain("Walter 3' · Pech (ET) 8' — Pichler 5'");
    const names = [...element.querySelectorAll('article > div span:first-child')].map(
      (span) => span.className
    );
    expect(names.some((name) => name.includes('text-gray-500'))).toBe(true);
  });

  it('highlights a live match', async () => {
    const element = await render(snapshot.matches[1]);
    expect(element.querySelector('article')!.className).toContain('card-highlight');
    expect(element.textContent).toMatch(/LIVE · \d+'/);
  });

  it('shows the time and placeholders of a scheduled KO match', async () => {
    const element = await render(snapshot.matches[2]);
    expect(element.textContent).toContain('09:30');
    expect(element.textContent).toContain('1. Gruppe A');
    expect(element.querySelectorAll('[aria-label="noch kein Ergebnis"]').length).toBe(2);
  });
});
