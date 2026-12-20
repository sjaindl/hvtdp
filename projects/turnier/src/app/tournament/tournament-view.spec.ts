import { fixtureMatch, fixtureSnapshot } from './testing/snapshot.fixture';
import {
  TournamentView,
  clockTime,
  formatDay,
  firstKoRound,
  formatTime,
  liveMinute,
  matchMinutes,
  penaltyText,
  playingTime,
  slots,
  visibleTabs,
  winner,
  withoutPlay,
} from './tournament-view';

describe('tournament view helpers', () => {
  it('writes the playing time, in halves if so, and takes the own one of a match', () => {
    expect(playingTime(10, false)).toBe('10 Minuten');
    expect(playingTime(10, true)).toBe('2 × 5 Minuten');
    expect(playingTime(15, true)).toBe('2 × 7,5 Minuten');
    const tournament = fixtureSnapshot().tournament;
    expect(matchMinutes(fixtureMatch(), tournament)).toBe(10);
    expect(matchMinutes(fixtureMatch({ duration: 20 }), tournament)).toBe(20);
  });

  it('formats days and times in Vienna time', () => {
    expect(formatDay('2027-01-16', '09:00:00.000')).toBe('Sa, 16. Jänner 2027 · 09:00');
    expect(formatDay('2027-01-16', null, true)).toBe('Samstag, 16. Jänner 2027');
    expect(formatTime('2027-01-16T08:40:00.000Z')).toBe('09:40');
    expect(clockTime('9:30')).toBe('09:30');
  });

  it('counts the match clock in started minutes', () => {
    const match = fixtureMatch({ clock: { startedAt: '2027-01-16T08:00:00.000Z', elapsed: 60 } });
    expect(liveMinute(match, Date.parse('2027-01-16T08:05:30.000Z'))).toBe(7);
    expect(liveMinute(fixtureMatch(), Date.now())).toBeNull();
  });

  it('decides a level KO match by penalties', () => {
    const match = fixtureMatch({
      status: 'finished',
      homeScore: 1,
      awayScore: 1,
      homePenalties: 3,
      awayPenalties: 4,
    });
    expect(winner(match)).toBe('away');
    expect(penaltyText(match, 'football')).toBe('n. 6m 3:4');
    expect(winner({ ...match, homePenalties: null, awayPenalties: null })).toBeNull();
  });

  it('lets the opponent of a Freilos through without playing', () => {
    const walkover = fixtureMatch({
      id: 'w',
      group: null,
      scheduledAt: '2027-01-16T07:00:00.000Z',
      home: { team: null, label: 'Freilos', bye: true },
      walkover: 'away',
    });
    expect(withoutPlay(walkover)).toBe(true);
    expect(winner(walkover)).toBe('away');
    expect(slots([walkover])[0].state).toBe('finished');
    const snapshot = fixtureSnapshot();
    snapshot.matches = [walkover, ...snapshot.matches];
    const view = new TournamentView(snapshot);
    expect(view.upcoming(5)).not.toContain(walkover);
    expect(view.current?.id).not.toBe('w');
  });

  it('drops a group match against a place with a Freilos, but not a KO match still waiting', () => {
    const dropped = fixtureMatch({ away: { team: null, label: 'Freilos', bye: true } });
    expect(withoutPlay(dropped)).toBe(true);
    expect(winner(dropped)).toBeNull();
    const waiting = fixtureMatch({
      group: null,
      home: { team: null, label: 'Freilos', bye: true },
      away: { team: null, label: 'Sieger Halbfinale 1' },
    });
    expect(withoutPlay(waiting)).toBe(false);
  });

  it('groups matches into time slots with a state', () => {
    const result = slots(fixtureSnapshot().matches);
    expect(result.map((slot) => [slot.matches.length, slot.state])).toEqual([
      [2, 'live'],
      [1, 'scheduled'],
    ]);
  });

  it('puts matches without a time after the scheduled ones', () => {
    const snapshot = fixtureSnapshot();
    snapshot.matches = snapshot.matches.map((match) =>
      match.id === 'm3' ? { ...match, scheduledAt: null } : { ...match, status: 'scheduled' }
    );
    const view = new TournamentView(snapshot);
    expect(view.matches.at(-1)?.id).toBe('m3');
    expect(view.current?.id).not.toBe('m3');
  });

  it('names the first KO round by the number of qualified teams', () => {
    expect(firstKoRound(8)).toBe('Viertelfinale');
    expect(firstKoRound(6)).toBe('Viertelfinale');
    expect(firstKoRound(2)).toBe('Finale');
    expect(firstKoRound(1)).toBeNull();
  });

  it('hides the draw and livestream tabs without content', () => {
    const snapshot = fixtureSnapshot();
    expect(visibleTabs(snapshot).map((tab) => tab.path)).not.toContain('livestream');
    snapshot.tournament.livestreamUrl = 'https://youtu.be/abcdefgh';
    snapshot.stages.forEach((stage) => (stage.draw = null));
    const paths = visibleTabs(snapshot).map((tab) => tab.path);
    expect(paths).toContain('livestream');
    expect(paths).not.toContain('auslosung');
  });
});

describe('TournamentView', () => {
  const view = new TournamentView(fixtureSnapshot());

  it('names the context, progress and format of the tournament', () => {
    expect(view.matchContext(view.matches[0])).toBe('Gruppe A · Feld 1');
    expect(view.matchContext(view.matches[2])).toBe('Finale · Feld 1');
    expect(view.progress).toBe('Gruppenphase');
    expect(view.format).toBe('2 Gruppen · KO ab Finale');
    expect(view.teamGroup('t3')).toBe('Gruppe B');
  });

  it('lists goals per side, own goals for the other side', () => {
    expect(view.eventLine(view.matches[0])?.text).toBe("Walter 3' · Pech (ET) 8' — Pichler 5'");
    expect(view.eventLine(fixtureMatch({ status: 'live', homeScore: 0, awayScore: 0 }))?.text).toBe(
      'Noch keine Tore'
    );
    expect(view.eventLine(fixtureMatch())).toBeNull();
  });

  it('shows legs and events in sports without goals', () => {
    const darts = new TournamentView(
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
        eventTypes: [
          {
            key: 'oneEighty',
            label: '180',
            icon: 'adjust',
            color: null,
            effect: 'none',
            stat: 'Meiste 180er',
            penaltyPoints: 0,
          },
        ],
      })
    );
    const match = fixtureMatch({
      status: 'live',
      homeScore: 1,
      awayScore: 0,
      sets: [
        { home: 3, away: 1 },
        { home: 2, away: 1 },
      ],
      events: [
        { id: 1, type: 'oneEighty', side: 'home', player: 'Kern', minute: null },
        { id: 2, type: 'oneEighty', side: 'home', player: 'Kern', minute: null },
      ],
    });
    expect(darts.eventLine(match)?.text).toBe('Satz 2 läuft · Legs 2:1 · 180: Kern (2)');
    expect(darts.liveLabel(match, Date.now())).toBe('LIVE · Satz 2');
    // Right after closing a set: the next one has no legs yet.
    const closed = { ...match, homeScore: 2 };
    expect(darts.liveLabel(closed, Date.now())).toBe('LIVE · Satz 3');
    expect(darts.eventLine({ ...closed, status: 'finished' })?.text).toBe(
      'Legs 3:1 · 2:1 · 180: Kern (2)'
    );
  });

  it('counts a round with a dropped match (Freilos place) as played', () => {
    const snapshot = fixtureSnapshot();
    const bye = { team: null, label: 'Freilos', bye: true };
    snapshot.matches = [
      fixtureMatch({ id: 'r1', group: 'gZ', round: 1, status: 'finished' }),
      fixtureMatch({ id: 'r1b', group: 'gZ', round: 1, away: bye }),
      fixtureMatch({ id: 'r2', group: 'gZ', round: 2 }),
    ];
    expect(new TournamentView(snapshot).groupRounds('gZ')).toEqual({ played: 1, total: 2 });
  });

  it('names the field of a match only when there are several', () => {
    const match = fixtureMatch({ field: 'Feld 1' });
    expect(new TournamentView(fixtureSnapshot()).fieldLabel(match)).toBe('Feld 1');
    const single = fixtureSnapshot({ fields: ['Feld 1'] });
    const view = new TournamentView(single);
    expect(view.fieldLabel(match)).toBeNull();
    expect(view.matchContext({ ...match, stage: 'groups', group: 'gA' })).not.toContain('Feld');
  });

  it('names the winner of a single last table as champion when there is no KO stage', () => {
    const snapshot = fixtureSnapshot();
    const [groups] = snapshot.stages;
    const table = { ...groups.groups[0], complete: true };
    snapshot.stages = [{ ...groups, groupCount: 1, groups: [table] }];
    const view = new TournamentView(snapshot);
    expect(view.champion).toBe(view.teamName(table.rows[0].team));
    snapshot.stages = [{ ...groups, groupCount: 1, groups: [{ ...table, complete: false }] }];
    expect(new TournamentView(snapshot).champion).toBeNull();
  });

  it('describes the game mode and builds the Ablauf from the schedule', () => {
    expect(view.modeText).toBe(
      'Sieg 3, Remis 1 Punkt. Bei Punktgleichheit zählen Tordifferenz, erzielte Tore, das direkte Duell und das Los.'
    );
    expect(view.timeline).toEqual([
      { time: '09:00', title: 'Gruppenphase', text: '2 Gruppen à 2 Teams · 10 Minuten' },
      { time: '09:30', title: 'Finale', text: null },
    ]);
  });

  it('writes a lead per tab', () => {
    expect(view.lead('teams')).toBe('4 Mannschaften in 2 Gruppen — mit allen gemeldeten Spielern.');
    expect(view.lead('spielplan')).toBe('3 Spiele auf 2 Feldern · 10 Minuten Spielzeit.');
    expect(view.lead('tabelle')).toBe(
      'Die Tabellen der Gruppen und der KO-Baum, laufend aktualisiert.'
    );
    expect(view.lead('statistiken')).toBe('Nach 1 von 3 Spielen.');
  });

  it('knows the champion once the final is decided', () => {
    const snapshot = fixtureSnapshot();
    Object.assign(snapshot.matches[2], {
      status: 'finished',
      homeScore: 0,
      awayScore: 2,
      home: { team: 't1', label: 'HV TDP Stainz' },
      away: { team: 't3', label: 'FC Rosental' },
    });
    snapshot.tournament.status = 'finished';
    const finished = new TournamentView(snapshot);
    expect(finished.champion).toBe('FC Rosental');
    expect(finished.progress).toBe('Turniersieger: FC Rosental');
  });
});
