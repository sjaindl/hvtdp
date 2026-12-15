import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { fixtureMatch, fixtureSnapshot } from '../../../tournament/testing/snapshot.fixture';
import { AdminApiService } from '../../admin-api.service';
import { AdminSnapshot } from '../../admin.model';
import { AdminTournamentService } from '../../admin-tournament.service';
import { clockSeconds } from '../../../tournament/tournament-view';
import { LiveEntryComponent, clockText, lastGoalEvent } from './live-entry.component';

describe('live entry helpers', () => {
  const types = fixtureSnapshot().tournament.eventTypes;

  it('finds the newest goal of a side, own goals of the other side included', () => {
    const match = fixtureMatch({
      events: [
        { id: 1, type: 'goal', side: 'home', player: 'Walter', minute: 3 },
        { id: 2, type: 'ownGoal', side: 'away', player: 'Pech', minute: 8 },
        { id: 3, type: 'goal', side: 'away', player: 'Pichler', minute: 9 },
      ],
    });
    expect(lastGoalEvent(match, 'home', types)?.id).toBe(2);
    expect(lastGoalEvent(match, 'away', types)?.id).toBe(3);
    expect(lastGoalEvent(fixtureMatch(), 'home', types)).toBeNull();
  });

  it('shows the running match clock', () => {
    const match = fixtureMatch({ clock: { startedAt: '2027-01-16T08:00:00.000Z', elapsed: 120 } });
    const seconds = clockSeconds(match, Date.parse('2027-01-16T08:05:12.000Z'));
    expect(clockText(seconds)).toBe('07:12');
    expect(clockText(clockSeconds(fixtureMatch(), Date.now()))).toBe('00:00');
  });
});

const adminSnapshot = (snapshot = fixtureSnapshot()): AdminSnapshot => ({
  ...snapshot,
  teams: snapshot.teams.map((team) => ({ ...team, contact: null })),
});

describe('LiveEntryComponent', () => {
  let store: AdminTournamentService;
  let component: LiveEntryComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    store = TestBed.inject(AdminTournamentService);
    store.snapshot.set(adminSnapshot());
    component = TestBed.runInInjectionContext(() => new LiveEntryComponent());
  });

  /** A snapshot reload: same content, new objects. */
  const reload = () => store.snapshot.set(adminSnapshot());

  it('keeps the chosen field across snapshot reloads', () => {
    expect(component.field()).toBe('Feld 1');
    component.field.set('Feld 2');
    reload();
    expect(component.field()).toBe('Feld 2');
    expect(component.current()?.id).toBe('m2');
  });

  it('keeps the chosen side of the same match across reloads, not for another match', () => {
    component.field.set('Feld 2');
    component.side.set('away');
    reload();
    expect(component.side()).toBe('away');
    component.field.set('Feld 1');
    expect(component.side()).toBe('home');
  });

  it('starts no empty set when closing one; the next leg starts the next set', () => {
    const api = TestBed.inject(AdminApiService);
    const update = vi.spyOn(api, 'updateMatch').mockResolvedValue(undefined as never);
    vi.spyOn(store, 'load').mockResolvedValue();
    const snapshot = fixtureSnapshot();
    snapshot.tournament.scoring.setsMode = true;
    snapshot.matches = [
      fixtureMatch({
        id: 'd',
        status: 'live',
        homeScore: 0,
        awayScore: 0,
        sets: [{ home: 3, away: 1 }],
      }),
    ];
    store.snapshot.set(adminSnapshot(snapshot));
    expect(component.currentSet()).toEqual({ home: 3, away: 1 });

    component.closeSet();
    expect(update).toHaveBeenLastCalledWith('d', { homeScore: 1, awayScore: 0 });

    snapshot.matches = [{ ...snapshot.matches[0], homeScore: 1 }];
    store.snapshot.set(adminSnapshot(snapshot));
    expect(component.currentSet()).toBeNull();
    expect(component.setNumber()).toBe(2);
    component.leg('away', 1);
    expect(update).toHaveBeenLastCalledWith('d', {
      sets: [
        { home: 3, away: 1 },
        { home: 0, away: 1 },
      ],
    });
  });

  it('finishes a level KO match once penalties decide it', async () => {
    const snapshot = fixtureSnapshot();
    snapshot.matches = [
      fixtureMatch({
        id: 'ko',
        stage: 'ko',
        group: null,
        status: 'live',
        homeScore: 2,
        awayScore: 2,
        homePenalties: 4,
        awayPenalties: 3,
      }),
    ];
    store.snapshot.set(adminSnapshot(snapshot));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await component.finish();
    expect(component.editing()).toBe(false);
    expect(confirm).toHaveBeenCalled();

    store.snapshot.set({
      ...adminSnapshot(snapshot),
      matches: [{ ...snapshot.matches[0], homePenalties: null, awayPenalties: null }],
    });
    await component.finish();
    expect(component.editing()).toBe(true);
    confirm.mockRestore();
  });

  it('stops the clock at half time when the match is played in halves', () => {
    const snapshot = fixtureSnapshot({ halves: true, matchDuration: 10 });
    const startedAt = '2027-01-16T08:00:00.000Z';
    snapshot.matches[0] = {
      ...snapshot.matches[0],
      status: 'live',
      clock: { startedAt, elapsed: 0 },
    };
    store.snapshot.set(adminSnapshot(snapshot));
    const api = TestBed.inject(AdminApiService);
    const clock = vi.spyOn(api, 'clock').mockResolvedValue(undefined as never);
    vi.spyOn(store, 'load').mockResolvedValue();

    component.now.set(Date.parse('2027-01-16T08:04:58.000Z'));
    TestBed.tick();
    expect(component.half()).toBe(1);
    expect(clock).not.toHaveBeenCalled();

    component.now.set(Date.parse('2027-01-16T08:05:01.000Z'));
    TestBed.tick();
    expect(component.half()).toBe(2);
    expect(clock).toHaveBeenCalledWith(snapshot.matches[0].id, 'pause', 300);
  });

  it('leaves the clock of the second half running', () => {
    const snapshot = fixtureSnapshot({ halves: true, matchDuration: 10 });
    // Restarted at half time: 300 s elapsed before this run.
    snapshot.matches[0] = {
      ...snapshot.matches[0],
      status: 'live',
      clock: { startedAt: '2027-01-16T08:00:00.000Z', elapsed: 300 },
    };
    store.snapshot.set(adminSnapshot(snapshot));
    const clock = vi.spyOn(TestBed.inject(AdminApiService), 'clock');
    component.now.set(Date.parse('2027-01-16T07:59:58.000Z'));
    TestBed.tick();
    component.now.set(Date.parse('2027-01-16T08:00:02.000Z'));
    TestBed.tick();
    expect(clock).not.toHaveBeenCalled();
  });

  it('saves an event for the match the picker was opened for', async () => {
    const api = TestBed.inject(AdminApiService);
    const add = vi.spyOn(api, 'addEvent').mockResolvedValue(undefined as never);
    vi.spyOn(store, 'load').mockResolvedValue();
    component.field.set('Feld 2');
    const match = component.current()!;
    component.side.set('away');
    component.openPicker(component.eventTypes()[0]);

    // Another device finishes the match meanwhile: the field's next match would be current.
    const snapshot = adminSnapshot();
    snapshot.matches = snapshot.matches.map((entry) =>
      entry.id === match.id ? { ...entry, status: 'finished' as const } : entry
    );
    store.snapshot.set(snapshot);
    expect(component.current()?.id).toBe(match.id);
    expect(component.side()).toBe('away');

    await component.saveEvent(null);
    expect(add).toHaveBeenCalledWith(match.id, expect.objectContaining({ side: 'away' }));
    expect(component.current()?.id).not.toBe(match.id);
  });

  it('uses the own playing time of a match', () => {
    const snapshot = fixtureSnapshot();
    component.field.set('Feld 2');
    const id = component.current()!.id;
    snapshot.matches = snapshot.matches.map((match) =>
      match.id === id ? { ...match, duration: 20 } : match
    );
    store.snapshot.set(adminSnapshot(snapshot));
    expect(component.duration()).toBe(20);
    expect(component.half()).toBeNull();
  });

  describe('last-minute warning', () => {
    const start = '2027-01-16T08:00:00.000Z';
    const at = (seconds: number) => Date.parse(start) + seconds * 1000;
    const live = (warning: boolean, duration: number | null = null) => {
      const snapshot = fixtureSnapshot({ lastMinuteWarning: warning, matchDuration: 10 });
      snapshot.matches[0] = {
        ...snapshot.matches[0],
        status: 'live',
        duration,
        clock: { startedAt: start, elapsed: 0 },
      };
      store.snapshot.set(adminSnapshot(snapshot));
      return vi.spyOn(component, 'alarm').mockImplementation(() => undefined);
    };

    it('sounds once when the running clock enters the last minute', () => {
      const alarm = live(true);
      component.now.set(at(8 * 60 + 58));
      TestBed.tick();
      expect(component.lastMinute()).toBe(false);

      component.now.set(at(9 * 60 + 1));
      TestBed.tick();
      expect(component.lastMinute()).toBe(true);
      expect(component.remaining()).toBe(59);
      component.now.set(at(9 * 60 + 2));
      TestBed.tick();
      expect(alarm).toHaveBeenCalledTimes(1);

      component.now.set(at(10 * 60 + 3));
      TestBed.tick();
      expect([component.lastMinute(), component.timeUp()]).toEqual([false, true]);
    });

    it('uses the own playing time of a match and stays silent when switched off', () => {
      let alarm = live(true, 20);
      component.now.set(at(9 * 60 + 30));
      TestBed.tick();
      expect(component.lastMinute()).toBe(false);
      expect(alarm).not.toHaveBeenCalled();

      alarm.mockRestore();
      alarm = live(false);
      component.now.set(at(8 * 60 + 59));
      TestBed.tick();
      component.now.set(at(9 * 60 + 30));
      TestBed.tick();
      expect(component.lastMinute()).toBe(false);
      expect(alarm).not.toHaveBeenCalled();
    });

    it('shows no warning while the clock stands at half time', () => {
      // 2 minutes in halves: half time and the last minute start together.
      const snapshot = fixtureSnapshot({ lastMinuteWarning: true, matchDuration: 2, halves: true });
      snapshot.matches[0] = {
        ...snapshot.matches[0],
        status: 'live',
        clock: { startedAt: null, elapsed: 60 },
      };
      store.snapshot.set(adminSnapshot(snapshot));
      expect(component.halfTime()).toBe(true);
      expect(component.lastMinute()).toBe(false);
    });
  });
});
