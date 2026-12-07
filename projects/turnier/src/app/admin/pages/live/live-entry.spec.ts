import { fixtureMatch, fixtureSnapshot } from '../../../tournament/testing/snapshot.fixture';
import { clockSeconds, clockText, lastGoalEvent } from './live-entry.component';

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
