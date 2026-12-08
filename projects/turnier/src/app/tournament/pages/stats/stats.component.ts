import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { MatchUtil } from '@hvtdp/shared/utils/match.util';
import { StatLeaders, TeamRecord } from '../../tournament.model';
import { TournamentLiveService } from '../../tournament-live.service';

const TOP = 5;

const RECORDS: Record<TeamRecord['key'], { icon: string; label: (unit: string) => string }> = {
  mostScored: { icon: 'trending_up', label: (unit) => `Meiste ${unit}` },
  fewestConceded: {
    icon: 'shield',
    label: (unit) => (unit === 'Tore' ? 'Wenigste Gegentore' : `Wenigste ${unit} abgegeben`),
  },
  biggestWin: { icon: 'bolt', label: () => 'Höchster Sieg' },
  fairPlay: { icon: 'handshake', label: () => 'Fair-Play-Wertung' },
};

/**
 * Statistiken (design: "Turnierplaner / Statistiken"): totals, one leader list per statistic of the event types
 * (Torschützen, Karten, 180er …) and the team records — all computed by the server from the match events.
 */
@Component({
  selector: 'app-stats',
  templateUrl: './stats.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyStateComponent],
})
export class StatsComponent {
  private live = inject(TournamentLiveService);

  readonly view = computed(() => this.live.view()!);
  readonly stats = computed(() => this.view().snapshot.stats);
  readonly unit = computed(() => this.stats().scoreUnit);
  readonly expanded = signal(new Set<string>());
  readonly hasData = computed(
    () => this.stats().played > 0 || this.stats().leaders.some((list) => list.rows.length)
  );

  /** Totals, then the number of each event type that is not a goal (cards, 180s …). */
  readonly tiles = computed(() => {
    const stats = this.stats();
    const sportIcon =
      this.view().tournament.eventTypes.find((type) => type.effect === 'goal')?.icon ??
      this.view().sport.icon;
    const tiles = [
      {
        icon: sportIcon,
        value: String(stats.scoreTotal),
        label: `${stats.scoreUnit} gesamt`,
        color: null as string | null,
      },
      {
        icon: 'speed',
        value: stats.perMatch.toLocaleString('de-AT'),
        label: `${stats.scoreUnit} pro Spiel`,
        color: null,
      },
    ];
    for (const type of this.view().tournament.eventTypes) {
      if (type.effect !== 'none' || !type.stat) continue;
      const count = this.view().matches.reduce(
        (sum, match) => sum + match.events.filter((event) => event.type === type.key).length,
        0
      );
      // "Gelbe Karte" → "Gelbe Karten"; labels like "180" or "High Finish" stay as they are.
      const label = count !== 1 && type.label.endsWith('e') ? `${type.label}n` : type.label;
      tiles.push({ icon: type.icon ?? 'star', value: String(count), label, color: type.color });
    }
    return tiles;
  });

  readonly leaders = computed(() =>
    this.stats().leaders.map((leaders) => {
      const open = this.expanded().has(leaders.category);
      const ranks = this.ranks(leaders);
      return {
        ...leaders,
        shown: (open ? leaders.rows : leaders.rows.slice(0, TOP)).map((row, index) => ({
          ...row,
          rank: ranks[index],
          name: row.player ?? 'Ohne Namen',
          initials: row.player ? MatchUtil.initials(row.player) : '?',
          teamName: this.view().teamName(row.team),
          types: Object.entries(row.byType).map(([key, count]) => {
            const type = this.view().eventType(key);
            return {
              key,
              count,
              icon: type?.icon ?? leaders.icon ?? 'star',
              color: type?.color ?? null,
              label: type?.label ?? key,
            };
          }),
        })),
        more: leaders.rows.length > TOP,
        open,
      };
    })
  );

  readonly records = computed(() =>
    this.stats().records.map((record) => {
      const meta = RECORDS[record.key];
      const unit = this.unit();
      if (record.key === 'biggestWin') {
        return {
          ...meta,
          label: meta.label(unit),
          who: `${this.view().teamName(record.home)} – ${this.view().teamName(record.away)}`,
          value: record.value,
        };
      }
      const value =
        record.key === 'fairPlay'
          ? `${record.value} ${record.value === 1 ? 'Strafpunkt' : 'Strafpunkte'}`
          : `${record.value} ${record.key === 'fewestConceded' && unit === 'Tore' ? 'Gegentore' : unit}`;
      return { ...meta, label: meta.label(unit), who: this.view().teamName(record.team), value };
    })
  );

  toggle(category: string) {
    this.expanded.update((open) => {
      const next = new Set(open);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }

  /** Shared ranks for equal values: 1, 2, 2, 4. */
  private ranks(leaders: StatLeaders): number[] {
    return leaders.rows.map(
      (row) => leaders.rows.findIndex((other) => other.value === row.value) + 1
    );
  }
}
