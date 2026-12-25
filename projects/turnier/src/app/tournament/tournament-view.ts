import {
  EventType,
  Match,
  MatchEvent,
  Side,
  Sport,
  Stage,
  Team,
  Tiebreaker,
  TimelineItem,
  Tournament,
  TournamentSnapshot,
  TournamentStatus,
} from './tournament.model';

/**
 * Texts and lookups the pages show for a snapshot. Pure functions plus `TournamentView`, which indexes one
 * snapshot (built once per snapshot in `TournamentLiveService.view`).
 */

export const SPORTS: Record<Sport, { label: string; icon: string }> = {
  football: { label: 'Fußball', icon: 'sports_soccer' },
  darts: { label: 'Big Darts', icon: 'adjust' },
  boccia: { label: 'Boccia', icon: 'sports_baseball' },
  other: { label: 'Turnier', icon: 'emoji_events' },
};

export const STATUS_LABELS: Record<TournamentStatus, string> = {
  draft: 'Entwurf',
  registration: 'Anmeldung',
  drawn: 'Ausgelost',
  running: 'Läuft',
  finished: 'Beendet',
};

export interface TournamentTab {
  /** Child path below `/:slug`, '' for the overview. */
  path: string;
  label: string;
  /** Page title (the nav label "Live" is the "Livestream" page). */
  title: string;
}

export const TABS: TournamentTab[] = [
  { path: '', label: 'Übersicht', title: 'Übersicht' },
  { path: 'teams', label: 'Teams', title: 'Teams' },
  { path: 'auslosung', label: 'Auslosung', title: 'Auslosung' },
  { path: 'spielplan', label: 'Spielplan', title: 'Spielplan' },
  { path: 'tabelle', label: 'Tabelle', title: 'Tabelle' },
  { path: 'statistiken', label: 'Statistiken', title: 'Statistiken' },
  { path: 'kantine', label: 'Kantine', title: 'Kantinenwertung' },
  { path: 'livestream', label: 'Live', title: 'Livestream' },
];

/** Tabs that have content: no "Auslosung" without a draw, no "Live" without a stream, "Kantine" only when on. */
export function visibleTabs(snapshot: TournamentSnapshot): TournamentTab[] {
  return TABS.filter((tab) => {
    if (tab.path === 'auslosung') return snapshot.stages.some((stage) => stage.draw);
    if (tab.path === 'livestream') return Boolean(snapshot.tournament.livestreamUrl);
    if (tab.path === 'kantine') return Boolean(snapshot.tournament.canteen && snapshot.canteen);
    return true;
  });
}

/** "Gruppe A", "Gruppe B", … (as the server names the groups). */
export const groupName = (index: number) => `Gruppe ${String.fromCharCode(65 + index)}`;

const TIME_ZONE = 'Europe/Vienna';

/** "09:00" from a Strapi time ("09:00:00.000") or a timeline entry ("9:30"). */
export function clockTime(time: string | null | undefined): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(time ?? '');
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : (time ?? '');
}

/** Local time (Vienna) of a timestamp: "11:40". */
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('de-AT', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TIME_ZONE,
  }).format(new Date(iso));
}

/** "Sa, 16. Jänner 2027 · 09:00" (`long`: "Samstag, …"). */
export function formatDay(date: string | null, startTime?: string | null, long = false): string {
  if (!date) return '';
  const day = new Intl.DateTimeFormat('de-AT', {
    weekday: long ? 'long' : 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(new Date(`${date.slice(0, 10)}T00:00:00Z`))
    .replace('.,', ',');
  return startTime ? `${day} · ${clockTime(startTime)}` : day;
}

/** Minute of a running match clock (1-based like a football clock), null without a clock. */
export function liveMinute(match: Match, now: number): number | null {
  const { startedAt, elapsed } = match.clock;
  if (!startedAt && !elapsed) return null;
  return Math.floor(clockSeconds(match, now) / 60) + 1;
}

/** Running time of a match clock in seconds. */
export function clockSeconds(match: Match, now: number) {
  const { startedAt, elapsed } = match.clock;
  const running = startedAt ? Math.max(0, (now - new Date(startedAt).getTime()) / 1000) : 0;
  return elapsed + running;
}

const hasScore = (match: Match) => match.homeScore !== null && match.awayScore !== null;

/**
 * Match that is not played because of a Freilos: a KO walkover or a Freilos on both sides, or a group match
 * against a place with a Freilos (Zwischenrunde).
 */
export const withoutPlay = (match: Match) =>
  match.group
    ? !!match.home.bye || !!match.away.bye
    : !!match.walkover || (!!match.home.bye && !!match.away.bye);

/**
 * Winning side of a finished match (penalties decide a level score) or of a walkover, null for a draw or no
 * result.
 */
export function winner(match: Match): Side | null {
  if (match.walkover) return match.walkover;
  if (match.status !== 'finished' || !hasScore(match)) return null;
  if (match.homeScore !== match.awayScore)
    return match.homeScore! > match.awayScore! ? 'home' : 'away';
  if (
    match.homePenalties !== null &&
    match.awayPenalties !== null &&
    match.homePenalties !== match.awayPenalties
  ) {
    return match.homePenalties > match.awayPenalties ? 'home' : 'away';
  }
  return null;
}

/** "n. 6m 4:3" for a match decided by penalties (football), "Entscheidung 4:3" in other sports. */
export function penaltyText(match: Match, sport: Sport): string | null {
  if (match.homePenalties === null || match.awayPenalties === null) return null;
  return `${sport === 'football' ? 'n. 6m' : 'Entscheidung'} ${match.homePenalties}:${match.awayPenalties}`;
}

/** Time order of the matches, then by field; matches without a time (KO placeholders) come last. */
/** Darts: number of the set being played (the score counts the decided sets). */
export function setNumber(match: Match): number {
  return (match.homeScore ?? 0) + (match.awayScore ?? 0) + 1;
}

/** Darts: legs of the set being played, null when no leg of it was entered yet. */
export function runningSet(match: Match): { home: number; away: number } | null {
  const sets = match.sets ?? [];
  return sets.length >= setNumber(match) ? sets[sets.length - 1] : null;
}

export const byMatchOrder = (a: Match, b: Match) =>
  (a.scheduledAt ?? '9999').localeCompare(b.scheduledAt ?? '9999') ||
  (a.field ?? '').localeCompare(b.field ?? '', 'de');

/** Matches sharing one start time (a row of the schedule). */
export interface MatchSlot {
  time: string | null;
  matches: Match[];
  state: 'finished' | 'live' | 'scheduled';
}

export function slots(matches: Match[]): MatchSlot[] {
  const result: MatchSlot[] = [];
  for (const match of [...matches].sort(byMatchOrder)) {
    const last = result[result.length - 1];
    if (last && last.time === match.scheduledAt) last.matches.push(match);
    else result.push({ time: match.scheduledAt, matches: [match], state: 'scheduled' });
  }
  for (const slot of result) {
    slot.state = slot.matches.some((match) => match.status === 'live')
      ? 'live'
      : slot.matches.every((match) => match.status === 'finished' || withoutPlay(match))
        ? 'finished'
        : 'scheduled';
  }
  return result;
}

const UNIT_DIFF: Record<string, string> = {
  Tore: 'Tordifferenz',
  Sätze: 'Satzdifferenz',
  Punkte: 'Punktedifferenz',
};

/** Short names of the ranking criteria, e.g. for the legend below the tables. */
export function tiebreakerLabel(tiebreaker: Tiebreaker, scoreUnit: string): string {
  switch (tiebreaker) {
    case 'points':
      return 'Punkte';
    case 'diff':
      return UNIT_DIFF[scoreUnit] ?? 'Differenz';
    case 'scored':
      return scoreUnit;
    case 'headToHead':
      return 'direktes Duell';
    case 'wins':
      return 'Siege';
    case 'legs':
      return 'Legdifferenz';
    case 'fairPlay':
      return 'Fair Play';
    case 'lots':
      return 'Los';
  }
}

const joinGerman = (parts: string[]) =>
  parts.length > 1
    ? `${parts.slice(0, -1).join(', ')} und ${parts[parts.length - 1]}`
    : (parts[0] ?? '');

/** Playing time of a match: its own duration, else the tournament's (both halves together). */
export function matchMinutes(match: Match | null, tournament: Tournament): number | null {
  return match?.duration ?? tournament.matchDuration ?? null;
}

/** "€ 12,50" (Austrian format), or another currency by its ISO code ("CHF 12,50"). */
export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('de-AT', { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** "10 Minuten", with halves "2 × 5 Minuten". */
export function playingTime(minutes: number, halves: boolean): string {
  return halves ? `2 × ${(minutes / 2).toLocaleString('de-AT')} Minuten` : `${minutes} Minuten`;
}

/** Name of a KO round by its number of matches (as on the server). */
export function roundName(matchCount: number): string {
  const names: Record<number, string> = {
    1: 'Finale',
    2: 'Halbfinale',
    4: 'Viertelfinale',
    8: 'Achtelfinale',
    16: 'Sechzehntelfinale',
  };
  return names[matchCount] ?? `Runde der letzten ${matchCount * 2}`;
}

/** Name of the first KO round for a number of qualified teams (the bracket is filled up to a power of two). */
export function firstKoRound(entrants: number): string | null {
  return entrants > 1 ? roundName(bracketSize(entrants) / 2) : null;
}

/** Slots of a KO bracket for `entrants` teams: the next power of two, byes fill it up (0 below two teams). */
export function bracketSize(entrants: number): number {
  return entrants > 1 ? 2 ** Math.ceil(Math.log2(entrants)) : 0;
}

export interface EventLine {
  icon: string;
  text: string;
}

/** Indexes a snapshot: names of teams and groups, the group of each team, the order of the matches. */
export class TournamentView {
  readonly tournament: Tournament;
  readonly sport: { label: string; icon: string };
  readonly matches: Match[];

  private readonly teams: Map<string, Team>;
  private readonly groups: Map<string, string>;
  private readonly stages: Map<string, Stage>;
  private readonly eventTypes: Map<string, EventType>;
  private readonly teamGroups: Map<string, string>;

  constructor(readonly snapshot: TournamentSnapshot) {
    this.tournament = snapshot.tournament;
    this.sport = SPORTS[this.tournament.sport] ?? SPORTS.other;
    this.matches = [...snapshot.matches].sort(byMatchOrder);
    this.teams = new Map(snapshot.teams.map((team) => [team.id, team]));
    this.groups = new Map(
      snapshot.stages.flatMap((stage) => stage.groups.map((group) => [group.id, group.name]))
    );
    this.stages = new Map(snapshot.stages.map((stage) => [stage.id, stage]));
    this.eventTypes = new Map(this.tournament.eventTypes.map((type) => [type.key, type]));
    this.teamGroups = this.groupOfTeams();
  }

  team(id: string | null): Team | undefined {
    return id ? this.teams.get(id) : undefined;
  }

  teamName(id: string | null): string {
    return this.team(id)?.name ?? '';
  }

  eventType(key: string): EventType | undefined {
    return this.eventTypes.get(key);
  }

  stage(id: string): Stage | undefined {
    return this.stages.get(id);
  }

  /** Group of a team in the first stage ("Gruppe A"), also while the draw is still running. */
  teamGroup(teamId: string): string | null {
    return this.teamGroups.get(teamId) ?? null;
  }

  private groupOfTeams(): Map<string, string> {
    const result = new Map<string, string>();
    const first = this.snapshot.stages[0];
    if (!first || first.type !== 'groups') return result;
    for (const group of first.groups) {
      for (const row of group.rows) result.set(row.team, group.name);
    }
    for (const lot of first.draw?.sequence ?? []) {
      if (lot.group !== null && !result.has(lot.team)) result.set(lot.team, groupName(lot.group));
    }
    return result;
  }

  get live(): Match[] {
    return this.matches.filter((match) => match.status === 'live');
  }

  /** Scheduled matches of the next `slotCount` start times. */
  upcoming(slotCount = 2): Match[] {
    const scheduled = this.matches.filter(
      (match) => match.status === 'scheduled' && !withoutPlay(match)
    );
    const times = [...new Set(scheduled.map((match) => match.scheduledAt))].slice(0, slotCount);
    return scheduled.filter((match) => times.includes(match.scheduledAt));
  }

  /** The latest finished matches, newest first. */
  recent(count = 4): Match[] {
    return this.matches
      .filter((match) => match.status === 'finished')
      .reverse()
      .slice(0, count);
  }

  /** The match that is on now (or next): live first, then the next scheduled one. */
  get current(): Match | undefined {
    return (
      this.live[0] ??
      this.matches.find((match) => match.status === 'scheduled' && !withoutPlay(match))
    );
  }

  /** Field of a match; null with a single field, where it tells nothing. */
  fieldLabel(match: Match): string | null {
    return this.tournament.fields.length > 1 ? match.field : null;
  }

  /** "Gruppe B · Feld 1", "Viertelfinale 1 · Feld 2" (without the field when there is only one). */
  matchContext(match: Match): string {
    const stage = this.stage(match.stage);
    const name =
      stage?.type === 'knockout'
        ? (match.label ?? match.roundName ?? stage.name)
        : ((match.group ? this.groups.get(match.group) : null) ?? stage?.name ?? '');
    return [name, this.fieldLabel(match)].filter(Boolean).join(' · ');
  }

  /** The winner of the final, once it is decided. */
  get champion(): string | null {
    const knockout = this.snapshot.stages.find((stage) => stage.type === 'knockout');
    if (!knockout) {
      // Without KO the last group stage decides, when it is a single table.
      const last = this.snapshot.stages.at(-1);
      const table = last?.type === 'groups' && last.groups.length === 1 ? last.groups[0] : null;
      return table?.complete && table.rows[0] ? this.teamName(table.rows[0].team) : null;
    }
    const final = this.matches
      .filter((match) => match.stage === knockout.id && match.roundName === 'Finale')
      .pop();
    const side = final ? winner(final) : null;
    return final && side ? final[side].label : null;
  }

  /** Hero status line: "Gruppenphase · Runde 3 von 6", "KO-Phase · Halbfinale". */
  get progress(): string {
    const status = this.tournament.status;
    if (status === 'finished')
      return this.champion ? `Turniersieger: ${this.champion}` : 'Turnier beendet';
    const match = this.current;
    if (!match) return status === 'registration' ? 'Anmeldung läuft' : STATUS_LABELS[status];
    const stage = this.stage(match.stage);
    if (!stage) return '';
    if (stage.type === 'knockout') return [stage.name, match.roundName].filter(Boolean).join(' · ');
    const rounds = Math.max(
      ...this.matches.filter((other) => other.stage === stage.id).map((other) => other.round ?? 0)
    );
    return rounds > 1 ? `${stage.name} · Runde ${match.round} von ${rounds}` : stage.name;
  }

  /** "3 Gruppen · KO ab Viertelfinale", "Jeder gegen jeden", "KO-System". */
  get format(): string {
    const parts: string[] = [];
    let entrants = this.snapshot.teams.length;
    for (const stage of this.snapshot.stages) {
      if (stage.type === 'groups') {
        const count = stage.groupCount ?? 1;
        parts.push(count > 1 ? `${count} Gruppen` : 'Jeder gegen jeden');
        entrants = count * (stage.advancePerGroup ?? 0) + (stage.advanceBest ?? 0);
      } else {
        const first = this.matches.find((match) => match.stage === stage.id && match.round === 1);
        const name = first?.roundName ?? firstKoRound(entrants);
        parts.push(parts.length ? `KO ab ${name ?? 'Finale'}` : 'KO-System');
      }
    }
    return parts.join(' · ');
  }

  /** "Sieg 3, Remis 1 Punkt. Bei Punktgleichheit zählen Tordifferenz, … und das Los." */
  get modeText(): string {
    const { scoring, tiebreakers } = this.tournament;
    const points = (value: number) => `${value} ${value === 1 ? 'Punkt' : 'Punkte'}`;
    const result = scoring.drawsAllowed
      ? `Sieg ${scoring.pointsWin}, Remis ${points(scoring.pointsDraw)}.`
      : `Sieg ${points(scoring.pointsWin)}, kein Remis.`;
    const criteria = tiebreakers
      .filter((tiebreaker) => tiebreaker !== 'points')
      .map((tiebreaker) => {
        const label = tiebreakerLabel(tiebreaker, scoring.scoreUnit);
        return tiebreaker === 'scored'
          ? `erzielte ${label}`
          : tiebreaker === 'headToHead'
            ? 'das direkte Duell'
            : tiebreaker === 'lots'
              ? 'das Los'
              : label;
      });
    return criteria.length
      ? `${result} Bei Punktgleichheit zählen ${joinGerman(criteria)}.`
      : result;
  }

  /** Ablauf: the entries from the CMS, otherwise one per group stage and KO round from the schedule. */
  get timeline(): TimelineItem[] {
    if (this.tournament.timeline.length) return this.tournament.timeline;
    const items: (TimelineItem & { at: string })[] = [];
    for (const stage of this.snapshot.stages) {
      const matches = this.matches.filter((match) => match.stage === stage.id && match.scheduledAt);
      if (!matches.length) continue;
      if (stage.type === 'groups') {
        const count = stage.groups.length || (stage.groupCount ?? 1);
        // A second group stage has fewer teams: count its places, not all teams.
        const size =
          Math.max(
            0,
            ...stage.groups.map((group) => group.placeholders?.length ?? group.rows.length)
          ) || Math.ceil(this.snapshot.teams.length / count);
        const minutes = this.tournament.matchDuration
          ? ` · ${playingTime(this.tournament.matchDuration, this.tournament.halves)}`
          : '';
        items.push({
          at: matches[0].scheduledAt!,
          time: formatTime(matches[0].scheduledAt),
          title: stage.name,
          text: (count > 1 ? `${count} Gruppen à ${size} Teams` : 'Jeder gegen jeden') + minutes,
        });
      } else {
        for (const name of [...new Set(matches.map((match) => match.roundName ?? stage.name))]) {
          const first = matches.find((match) => (match.roundName ?? stage.name) === name)!;
          items.push({
            at: first.scheduledAt!,
            time: formatTime(first.scheduledAt),
            title: name,
            text: null,
          });
        }
      }
    }
    if (!items.length && this.tournament.startTime) {
      return [{ time: clockTime(this.tournament.startTime), title: 'Turnierbeginn', text: null }];
    }
    return items
      .sort((a, b) => a.at.localeCompare(b.at))
      .map(({ time, title, text }) => ({ time, title, text }));
  }

  /** Lead text below the page title of a tab. */
  lead(tab: string): string {
    const { teams, stages, matches, stats } = this.snapshot;
    const t = this.tournament;
    const groupCount = stages[0]?.type === 'groups' ? (stages[0].groupCount ?? 1) : 0;
    switch (tab) {
      case 'teams':
        return groupCount > 1
          ? `${teams.length} Mannschaften in ${groupCount} Gruppen — mit allen gemeldeten Spielern.`
          : `${teams.length} Mannschaften — mit allen gemeldeten Spielern.`;
      case 'auslosung': {
        const draw = stages.find((stage) => stage.draw)?.draw;
        if (!draw) return 'Die Auslosung folgt.';
        if (!groupCount) return 'Die Setzliste der KO-Phase, gezogen aus allen Teams.';
        if (draw.revealed < draw.total)
          return `Live-Auslosung: ${draw.revealed} von ${draw.total} Losen gezogen.`;
        return t.usePots && teams.some((team) => team.pot !== null)
          ? 'Die Teams aus einem Topf kommen in verschiedene Gruppen.'
          : 'So wurden die Gruppen gezogen.';
      }
      case 'spielplan': {
        if (!matches.length) return 'Der Spielplan entsteht mit der Auslosung.';
        const fields = t.fields.length || 1;
        const minutes = t.matchDuration
          ? ` · ${playingTime(t.matchDuration, t.halves)} Spielzeit`
          : '';
        return `${matches.length} Spiele auf ${fields} ${fields === 1 ? 'Feld' : 'Feldern'}${minutes}.`;
      }
      case 'tabelle': {
        const knockout = stages.some((stage) => stage.type === 'knockout');
        if (!groupCount) return 'Der KO-Baum, laufend aktualisiert.';
        const groupStages = stages.filter((stage) => stage.type === 'groups').length;
        const parts = [
          groupStages > 1
            ? 'Die Tabellen beider Gruppenphasen'
            : groupCount > 1
              ? 'Die Tabellen der Gruppen'
              : 'Die Tabelle',
          ...(knockout ? ['der KO-Baum'] : []),
        ];
        return `${parts.join(' und ')}, laufend aktualisiert.`;
      }
      case 'statistiken':
        return stats.played
          ? `Nach ${stats.played} von ${stats.total} Spielen.`
          : 'Die Statistiken starten mit dem ersten Ergebnis.';
      case 'kantine':
        return 'Welches Team lässt in der Kantine am meisten springen? Laufend aktualisiert.';
      case 'livestream':
        return t.venue ? `Live aus: ${t.venue}.` : 'Das Turnier live auf YouTube.';
      default:
        return t.lead ?? '';
    }
  }

  /**
   * Played rounds of a group ("nach 2 von 3 Runden"): rounds whose matches are all finished or dropped (against a
   * Freilos place).
   */
  groupRounds(groupId: string): { played: number; total: number } {
    const matches = this.matches.filter((match) => match.group === groupId);
    const rounds = [...new Set(matches.map((match) => match.round ?? 0))];
    const played = rounds.filter((round) =>
      matches.every(
        (match) => match.round !== round || match.status === 'finished' || withoutPlay(match)
      )
    );
    return { played: played.length, total: rounds.length };
  }

  /** Status chip text of a live match: "LIVE · 7'", "LIVE · Satz 3". */
  liveLabel(match: Match, now: number): string {
    const minute = liveMinute(match, now);
    if (minute !== null) return `LIVE · ${minute}'`;
    if (this.tournament.scoring.setsMode && match.sets?.length)
      return `LIVE · Satz ${setNumber(match)}`;
    return 'LIVE';
  }

  /**
   * Line below the score: the goals ("Huber 3', 9' · Kern 12' — Pichler 8'") or, in sports without goals, the
   * legs and the other events ("Legs 3:1 · 2:3 · 180: Kern (2)").
   */
  eventLine(match: Match): EventLine | null {
    const types = this.tournament.eventTypes;
    const goalType = types.find((type) => type.effect === 'goal');
    if (goalType) {
      const scoring = (side: Side) =>
        match.events.filter((event) => {
          const effect = this.eventType(event.type)?.effect;
          return (
            (effect === 'goal' && event.side === side) ||
            (effect === 'ownGoal' && event.side !== side)
          );
        });
      const home = this.scorers(scoring('home'));
      const away = this.scorers(scoring('away'));
      const icon = goalType.icon ?? 'sports_soccer';
      if (home || away)
        return { icon, text: home && away ? `${home} — ${away}` : home || `— ${away}` };
      if (match.status === 'live') return { icon, text: 'Noch keine Tore' };
      return null;
    }

    const parts: string[] = [];
    if (match.sets?.length) {
      const running = match.status === 'live' ? runningSet(match) : null;
      parts.push(
        running
          ? `Satz ${setNumber(match)} läuft · Legs ${running.home}:${running.away}`
          : `Legs ${match.sets.map((set) => `${set.home}:${set.away}`).join(' · ')}`
      );
    }
    for (const type of types) {
      const events = match.events.filter((event) => event.type === type.key);
      if (events.length) parts.push(`${type.label}: ${this.counted(events)}`);
    }
    return parts.length
      ? { icon: types[0]?.icon ?? this.sport.icon, text: parts.join(' · ') }
      : null;
  }

  /** "Huber 3', 9' · Kern" — players in the order of their first event, own goals marked. */
  private scorers(events: MatchEvent[]): string {
    const players = new Map<string, string[]>();
    for (const event of events) {
      const own = this.eventType(event.type)?.effect === 'ownGoal';
      const name = `${event.player || 'Tor'}${own ? ' (ET)' : ''}`;
      const minutes = players.get(name) ?? [];
      minutes.push(event.minute !== null ? `${event.minute}'` : '');
      players.set(name, minutes);
    }
    return [...players]
      .map(([name, minutes]) => {
        const known = minutes.filter(Boolean);
        if (known.length) return `${name} ${known.join(', ')}`;
        return minutes.length > 1 ? `${name} (${minutes.length})` : name;
      })
      .join(' · ');
  }

  /** "Kern (2), Url". */
  private counted(events: MatchEvent[]): string {
    const counts = new Map<string, number>();
    for (const event of events)
      counts.set(event.player || 'Team', (counts.get(event.player || 'Team') ?? 0) + 1);
    return [...counts].map(([name, count]) => (count > 1 ? `${name} (${count})` : name)).join(', ');
  }
}
