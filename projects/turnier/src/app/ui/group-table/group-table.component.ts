import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { TableRow } from '../../tournament/tournament.model';
import { TournamentLiveService } from '../../tournament/tournament-live.service';

/**
 * Table of a group (design: "TP/TableHead", "TP/TableRow", "TP/StandingCard"): a table from md on, cards on
 * phones (no horizontal scrolling). Columns follow the scoring: no "U" without draws, "Legs" in darts. Ranks up
 * to `qualify` get the pink bar. `best` is the table of the best teams of one rank, labelled by group.
 */
@Component({
  selector: 'app-group-table',
  templateUrl: './group-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class GroupTableComponent {
  private live = inject(TournamentLiveService);

  readonly rows = input.required<TableRow[]>();
  readonly qualify = input(0);
  readonly best = input(false);

  readonly scoring = computed(() => this.live.view()!.tournament.scoring);

  name(row: TableRow): string {
    return this.live.view()!.teamName(row.team);
  }

  /** Rank column: the place, or the group letter in the "best of" table. */
  rank(row: TableRow): string {
    return this.best() && row.group ? row.group.replace(/^Gruppe\s+/, '') : String(row.rank);
  }

  diff(value: number): string {
    return value > 0 ? `+${value}` : String(value);
  }

  /** Card line: "3 Sp · 2 S · 1 U · 0 N · 8:3", darts "… · Sätze 10:4 · Legs 34:21". */
  summary(row: TableRow): string {
    const { drawsAllowed, setsMode, scoreUnit } = this.scoring();
    const parts = [
      `${row.played} Sp`,
      `${row.won} S`,
      ...(drawsAllowed ? [`${row.drawn} U`] : []),
      `${row.lost} N`,
    ];
    if (setsMode)
      parts.push(
        `${scoreUnit} ${row.scored}:${row.conceded}`,
        `Legs ${row.legsFor}:${row.legsAgainst}`
      );
    else
      parts.push(
        scoreUnit === 'Tore'
          ? `${row.scored}:${row.conceded}`
          : `${scoreUnit} ${row.scored}:${row.conceded}`
      );
    return parts.join(' · ');
  }
}
