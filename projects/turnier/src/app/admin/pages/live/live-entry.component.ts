import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';

import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { EventType, Match, MatchEvent, Side } from '../../../tournament/tournament.model';
import {
  byMatchOrder,
  clockSeconds,
  formatTime,
  liveMinute,
  matchMinutes,
  runningSet,
  setNumber,
  withoutPlay,
} from '../../../tournament/tournament-view';
import { ThemeToggleComponent } from '../../../ui/theme-toggle/theme-toggle.component';
import { AdminApiService } from '../../admin-api.service';
import { AdminTournamentService } from '../../admin-tournament.service';
import { MatchEditSheetComponent } from '../../ui/match-edit/match-edit-sheet.component';
import { AdminPageHeaderComponent } from '../../ui/page-header/admin-page-header.component';
import { AdminSheetComponent } from '../../ui/sheet/admin-sheet.component';

const other = (side: Side): Side => (side === 'home' ? 'away' : 'home');

/** "07:12" */
export function clockText(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

/**
 * The newest event that counts a goal for `side` (a goal of that side or an own goal of the other one): "−"
 * takes it back, so the score and the statistics stay in step.
 */
export function lastGoalEvent(match: Match, side: Side, types: EventType[]): MatchEvent | null {
  const effect = (key: string) => types.find((type) => type.key === key)?.effect;
  return (
    [...match.events]
      .reverse()
      .find(
        (event) =>
          (effect(event.type) === 'goal' && event.side === side) ||
          (effect(event.type) === 'ownGoal' && event.side === other(side))
      ) ?? null
  );
}

/**
 * "Live-Erfassung" (design: "Turnierplaner Admin / Live-Erfassung", mobile-first for the pitch side): the matches
 * of a field, and for the chosen match the clock, the score, the event buttons with the player picker and the
 * event log with undo. Every tap is saved right away (status top right); the public pages update via SSE.
 * On phones the list and the entry are separate pages (`live` and `live/:match`).
 */
@Component({
  selector: 'app-live-entry',
  templateUrl: './live-entry.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    NgTemplateOutlet,
    AdminPageHeaderComponent,
    AdminSheetComponent,
    MatchEditSheetComponent,
    ThemeToggleComponent,
  ],
})
export class LiveEntryComponent {
  readonly store = inject(AdminTournamentService);
  private api = inject(AdminApiService);
  private router = inject(Router);
  private toast = inject(ToastService);

  /** Route parameter: documentId of the match. */
  readonly match = input<string>();

  readonly now = signal(Date.now());
  readonly formatTime = formatTime;
  readonly clockText = clockText;
  readonly sides = ['home', 'away'] as const;

  readonly matches = computed(() => this.store.snapshot()?.matches ?? []);
  readonly fields = computed(() => this.store.tournament()?.fields ?? []);
  readonly eventTypes = computed(() => this.store.tournament()?.eventTypes ?? []);
  readonly goalType = computed(
    () => this.eventTypes().find((type) => type.effect === 'goal') ?? null
  );
  readonly setsMode = computed(() => this.store.tournament()?.scoring.setsMode ?? false);

  /**
   * The match of the route, else (desktop) the first live or upcoming one of the field — but while the player
   * picker is open the match it was opened for, so a reload (match finished on another device) can't move the
   * event, the side or the player list to the next match.
   */
  readonly current = computed(() => {
    const id = this.match() ?? (this.picking() ? this.pickingMatch() : null);
    const matches = this.matches();
    if (id) return matches.find((match) => match.id === id) ?? null;
    const field = this.field();
    const onField = matches.filter((match) => !field || match.field === field);
    return (
      onField.find((match) => match.status === 'live') ??
      onField.find((match) => match.status === 'scheduled' && match.home.team && match.away.team) ??
      null
    );
  });
  /** Resets only when its default changes (another route match or field list), not on every snapshot reload. */
  readonly field = linkedSignal<string | null, string | null>({
    source: () => {
      const id = this.match();
      const match = id ? this.matches().find((entry) => entry.id === id) : null;
      return match?.field ?? this.fields()[0] ?? null;
    },
    computation: (field, previous) =>
      previous && previous.source === field ? previous.value : field,
  });
  readonly fieldMatches = computed(() => {
    const field = this.field();
    const list = this.matches()
      .filter((match) => !field || match.field === field)
      .sort(byMatchOrder);
    // Open matches first in time order, finished ones (and those a Freilos settled) at the end.
    const done = (match: Match) => match.status === 'finished' || withoutPlay(match);
    return [...list.filter((match) => !done(match)), ...list.filter(done).reverse()];
  });
  readonly nextId = computed(
    () =>
      this.fieldMatches().find((match) => match.status === 'scheduled' && !withoutPlay(match))
        ?.id ?? null
  );

  /** Back to home when another match is chosen; reloads of the same match keep it (open player picker). */
  readonly side = linkedSignal<string | null, Side>({
    source: () => this.current()?.id ?? null,
    computation: (id, previous) => (previous && previous.source === id ? previous.value : 'home'),
  });
  /** Event type whose player picker is open. */
  readonly picking = signal<EventType | null>(null);
  /** Match the open picker belongs to. */
  private readonly pickingMatch = signal<string | null>(null);
  readonly pickedPlayer = signal<string | null>(null);
  readonly editing = signal(false);

  readonly seconds = computed(() => {
    const match = this.current();
    return match ? clockSeconds(match, this.now()) : 0;
  });
  readonly running = computed(() => !!this.current()?.clock.startedAt);
  /** Playing time of the match in minutes (its own, else the tournament's). */
  readonly duration = computed(() => {
    const tournament = this.store.tournament();
    return tournament ? matchMinutes(this.current(), tournament) : null;
  });
  /** Seconds of the first half; null without halves. */
  readonly halfSeconds = computed(() => {
    const duration = this.duration();
    return this.store.tournament()?.halves && duration ? (duration * 60) / 2 : null;
  });
  readonly half = computed(() => {
    const half = this.halfSeconds();
    return half === null ? null : this.seconds() < half ? 1 : 2;
  });
  /** The clock stands at half time (stopped there automatically, not yet restarted). */
  readonly halfTime = computed(() => {
    const half = this.halfSeconds();
    return half !== null && !this.running() && this.seconds() >= half && this.seconds() < half + 5;
  });
  /** Clock of the last tick, to notice when the running clock passes half time. */
  private lastTick: { id: string; seconds: number } | null = null;

  /** Seconds left in the match (its own duration, else the tournament's). */
  readonly remaining = computed(() => {
    const duration = this.duration();
    return duration ? duration * 60 - this.seconds() : null;
  });
  /** Not while the clock stands at half time (a short match can reach both at once). */
  private readonly warning = computed(
    () =>
      !!this.store.tournament()?.lastMinuteWarning &&
      this.current()?.status === 'live' &&
      !this.halfTime()
  );
  /** Last-minute warning (Basisdaten): from one minute before the end until the time is up. */
  readonly lastMinute = computed(() => {
    const remaining = this.remaining();
    return this.warning() && remaining !== null && remaining > 0 && remaining <= 60;
  });
  readonly timeUp = computed(() => {
    const remaining = this.remaining();
    return this.warning() && remaining !== null && remaining <= 0;
  });
  /** Remaining time of the last tick, to sound the alarm once when the last minute starts. */
  private lastWarningTick: { id: string; remaining: number } | null = null;
  private audio: AudioContext | null = null;
  readonly events = computed(() => [...(this.current()?.events ?? [])].reverse());
  readonly currentSet = computed(() => {
    const match = this.current();
    return match ? runningSet(match) : null;
  });
  readonly setNumber = computed(() => {
    const match = this.current();
    return match ? setNumber(match) : 1;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    // Last-minute warning: sound and vibration once when the running clock enters the last minute.
    effect(() => {
      const match = this.current();
      const remaining = this.remaining();
      if (!match || remaining === null || !this.warning() || !this.running()) {
        this.lastWarningTick = null;
        return;
      }
      const previous =
        this.lastWarningTick?.id === match.id ? this.lastWarningTick.remaining : null;
      this.lastWarningTick = { id: match.id, remaining };
      if (previous !== null && previous > 60 && remaining <= 60) untracked(() => this.alarm());
    });
    inject(DestroyRef).onDestroy(() => void this.audio?.close().catch(() => undefined));
    // With halves the clock stops by itself at half time; the admin restarts it for the second half. The pause
    // names the half-time second, so a late one (throttled background tab) still stops the clock there; a clock
    // restarted for the second half (elapsed already at half time) is left alone.
    effect(() => {
      const match = this.current();
      const seconds = this.seconds();
      const half = this.halfSeconds();
      if (!match || half === null || !this.running()) {
        this.lastTick = null;
        return;
      }
      const previous = this.lastTick?.id === match.id ? this.lastTick.seconds : null;
      this.lastTick = { id: match.id, seconds };
      if (previous !== null && previous < half && seconds >= half && match.clock.elapsed < half) {
        untracked(() => void this.store.run(() => this.api.clock(match.id, 'pause', half)));
      }
    });
  }

  teamName(match: Match, side: Side) {
    return match[side].label;
  }

  /** "09:40 · Feld 2"; without the field when there is only one. */
  kickoff(match: Match) {
    return [formatTime(match.scheduledAt), this.store.view()?.fieldLabel(match)]
      .filter(Boolean)
      .join(' · ');
  }

  context(match: Match) {
    const view = this.store.view();
    const parts = [view?.matchContext(match), formatTime(match.scheduledAt)].filter(Boolean);
    return parts.join(' · ');
  }

  eventType(key: string) {
    return this.eventTypes().find((type) => type.key === key);
  }

  players(side: Side) {
    const match = this.current();
    const team = this.store.snapshot()?.teams.find((entry) => entry.id === match?.[side].team);
    return [...(team?.players ?? [])].sort((a, b) => (a.number ?? 999) - (b.number ?? 999));
  }

  private matchId() {
    return this.current()!.id;
  }

  pickerSubtitle() {
    const match = this.current();
    const minute = match ? liveMinute(match, this.now()) : null;
    return minute ? `Wer war es? · Minute ${minute}'` : 'Wer war es?';
  }

  // Score

  plus(side: Side) {
    const goal = this.goalType();
    if (goal) {
      this.side.set(side);
      this.openPicker(goal);
      return;
    }
    this.setScore(side, 1);
  }

  minus(side: Side) {
    const match = this.current()!;
    const event = lastGoalEvent(match, side, this.eventTypes());
    if (event) {
      void this.store.run(() => this.api.removeEvent(match.id, event.id));
      return;
    }
    this.setScore(side, -1);
  }

  private setScore(side: Side, by: 1 | -1) {
    const match = this.current()!;
    const key = side === 'home' ? 'homeScore' : 'awayScore';
    const value = Math.max(0, (match[key] ?? 0) + by);
    void this.store.run(() =>
      this.api.updateMatch(match.id, {
        homeScore: match.homeScore ?? 0,
        awayScore: match.awayScore ?? 0,
        [key]: value,
        ...(match.status === 'scheduled' ? { status: 'live' as const } : {}),
      })
    );
  }

  // Darts: legs of the current set

  leg(side: Side, by: 1 | -1) {
    const match = this.current()!;
    if (by < 0 && !this.currentSet()) return;
    const sets = (match.sets ?? []).map((set) => ({ ...set }));
    // The first leg of a set starts it.
    if (!this.currentSet()) sets.push({ home: 0, away: 0 });
    const set = sets[sets.length - 1];
    set[side] = Math.max(0, set[side] + by);
    void this.store.run(() => this.api.updateMatch(match.id, { sets }));
  }

  /** Closes the current set: its winner gets the set; the next set begins with its first leg. */
  closeSet() {
    const match = this.current()!;
    const set = this.currentSet();
    if (!set || set.home === set.away) {
      this.toast.show('Der Satz ist noch nicht entschieden.', 'info');
      return;
    }
    const winner: Side = set.home > set.away ? 'home' : 'away';
    void this.store.run(() =>
      this.api.updateMatch(match.id, {
        homeScore: (match.homeScore ?? 0) + (winner === 'home' ? 1 : 0),
        awayScore: (match.awayScore ?? 0) + (winner === 'away' ? 1 : 0),
        ...(match.status === 'scheduled' ? { status: 'live' as const } : {}),
      })
    );
  }

  // Events

  openPicker(type: EventType) {
    this.pickedPlayer.set(null);
    this.pickingMatch.set(this.current()?.id ?? null);
    this.picking.set(type);
  }

  async saveEvent(player: string | null) {
    const type = this.picking();
    // Read before closing the picker, which releases current().
    const match = this.current();
    const side = this.side();
    this.picking.set(null);
    if (!type || !match) return;
    await this.store.run(() =>
      this.api.addEvent(match.id, {
        type: type.key,
        side,
        player,
        minute: liveMinute(match, Date.now()),
      })
    );
  }

  undo(event: MatchEvent) {
    void this.store.run(() => this.api.removeEvent(this.matchId(), event.id));
  }

  // Clock and status

  toggleClock() {
    const action = this.running() ? 'pause' : 'start';
    if (action === 'start') this.prepareAlarm();
    void this.store.run(() => this.api.clock(this.matchId(), action));
  }

  start() {
    this.prepareAlarm();
    void this.store.run(() => this.api.clock(this.matchId(), 'start'));
  }

  /** Browsers only play sound that a tap allowed: the audio is set up when the clock is started. */
  private prepareAlarm() {
    if (!this.store.tournament()?.lastMinuteWarning) return;
    try {
      this.audio ??= new AudioContext();
      void this.audio.resume();
    } catch {
      // No Web Audio: the warning stays visual (and vibrates).
    }
  }

  /** Three short beeps (generated, no audio file) and a vibration on phones. */
  alarm() {
    navigator.vibrate?.([250, 100, 250, 100, 250]);
    try {
      this.audio ??= new AudioContext();
      const audio = this.audio;
      [0, 0.25, 0.5].forEach((offset, index) => {
        const start = audio.currentTime + offset;
        const tone = audio.createOscillator();
        const volume = audio.createGain();
        tone.type = 'square';
        tone.frequency.value = index === 2 ? 1175 : 880;
        volume.gain.setValueAtTime(0.0001, start);
        volume.gain.exponentialRampToValueAtTime(0.2, start + 0.02);
        volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
        tone.connect(volume).connect(audio.destination);
        tone.start(start);
        tone.stop(start + 0.22);
      });
    } catch {
      // No Web Audio: the warning stays visual.
    }
  }

  async finish() {
    const match = this.current()!;
    const decided =
      match.homeScore !== match.awayScore ||
      (match.homePenalties !== null &&
        match.awayPenalties !== null &&
        match.homePenalties !== match.awayPenalties);
    if (!match.group && !decided) {
      this.toast.show('Gleichstand im KO-Spiel: trage die Entscheidung ein.', 'info');
      this.editing.set(true);
      return;
    }
    if (!confirm(`Spiel beenden? Endstand ${match.homeScore ?? 0}:${match.awayScore ?? 0}.`))
      return;
    const done = await this.store.run(async () => {
      if (match.clock.startedAt) await this.api.clock(match.id, 'pause');
      return this.api.updateMatch(match.id, {
        status: 'finished',
        homeScore: match.homeScore ?? 0,
        awayScore: match.awayScore ?? 0,
      });
    }, 'Spiel beendet.');
    if (done && this.match()) {
      const next = this.nextId();
      void this.router.navigate(['/admin', this.store.id(), 'live', ...(next ? [next] : [])]);
    }
  }

  reopen() {
    void this.store.run(() => this.api.updateMatch(this.matchId(), { status: 'live' }));
  }
}
