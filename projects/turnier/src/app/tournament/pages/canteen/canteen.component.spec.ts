import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { CanteenDisplay, CanteenRow } from '../../tournament.model';
import { fixtureSnapshot } from '../../testing/snapshot.fixture';
import { TournamentLiveService } from '../../tournament-live.service';
import { visibleTabs } from '../../tournament-view';
import { CanteenComponent } from './canteen.component';

describe('public Kantinenwertung', () => {
  const snapshotWith = (display: CanteenDisplay, rows: CanteenRow[]) => {
    const snapshot = fixtureSnapshot({ canteen: true, canteenDisplay: display });
    snapshot.canteen = { display, rows };
    return snapshot;
  };

  const render = async (display: CanteenDisplay, rows: CanteenRow[]) => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    TestBed.inject(TournamentLiveService).snapshot.set(snapshotWith(display, rows));
    const fixture = TestBed.createComponent(CanteenComponent);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };

  it('is a tab only when the tournament has it', () => {
    expect(visibleTabs(snapshotWith('amounts', [])).some((tab) => tab.path === 'kantine')).toBe(
      true
    );
    expect(visibleTabs(fixtureSnapshot()).some((tab) => tab.path === 'kantine')).toBe(false);
  });

  it('shows the ranking with amounts', async () => {
    const element = await render('amounts', [
      { team: 't1', rank: 1, total: 24.5, drinks: 7 },
      { team: 't2', rank: 2, total: 8, drinks: 2 },
    ]);
    const first = element.querySelector('li')!.textContent!.replace(/\s+/g, ' ');
    expect(first).toContain('HV TDP Stainz');
    expect(first).toContain('7 Getränke');
    expect(first).toMatch(/€\s24,50/);
  });

  it('shows only the order without amounts', async () => {
    const element = await render('ranking', [
      { team: 't2', rank: 1 },
      { team: 't1', rank: 2 },
    ]);
    expect(element.textContent).not.toContain('€');
    expect(element.querySelector('li')!.textContent).toContain('SG Stallhofen');
  });

  it('draws bars relative to the leader', async () => {
    const element = await render('bars', [
      { team: 't1', rank: 1, share: 1 },
      { team: 't2', rank: 2, share: 0.5 },
    ]);
    const bars = [...element.querySelectorAll<HTMLElement>('li span.block')].map(
      (bar) => bar.style.width
    );
    expect(bars).toEqual(['100%', '50%']);
    expect(element.textContent).not.toContain('€');
  });

  it('waits for the first booking', async () => {
    const element = await render('amounts', [
      { team: 't1', rank: 1, total: 0, drinks: 0 },
      { team: 't2', rank: 1, total: 0, drinks: 0 },
    ]);
    expect(element.textContent).toContain('Noch nichts gebucht');
  });
});
