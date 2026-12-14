import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CdkDrag, CdkDragEnd, CdkDragMove } from '@angular/cdk/drag-drop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { groupName } from '../../../tournament/tournament-view';
import { AdminApiService } from '../../admin-api.service';
import { publicUrl } from '../../admin-host';
import { AdminTournamentService } from '../../admin-tournament.service';
import { AdminPageHeaderComponent } from '../../ui/page-header/admin-page-header.component';

const MODES = [
  {
    value: 'live',
    title: 'Live ziehen',
    text: 'Los für Los — die öffentliche Seite zeigt jede Ziehung sofort.',
  },
  { value: 'instant', title: 'Sofort komplett', text: 'Alle Teams auf einmal zufällig verteilen.' },
] as const;

/**
 * "Auslosung" (design: "Turnierplaner Admin / Auslosung"): settings, then the draw of the first stage — live
 * (one lot per click, the public page shows each one) or all at once. Before confirming, two teams can be
 * swapped by tapping them; confirming creates the groups and the whole schedule.
 */
@Component({
  selector: 'app-admin-draw',
  templateUrl: './admin-draw.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, AdminPageHeaderComponent, CdkDrag],
})
export class AdminDrawComponent {
  readonly store = inject(AdminTournamentService);
  private api = inject(AdminApiService);
  private toast = inject(ToastService);
  private location = inject(DOCUMENT).location;

  readonly modes = MODES;
  readonly mode = signal<'live' | 'instant'>('live');
  /** First team picked for a swap. */
  readonly swapA = signal<string | null>(null);
  /** Team being dragged and the team under the pointer (dropping there swaps the two). */
  readonly dragging = signal<string | null>(null);
  readonly dropTarget = signal<string | null>(null);
  /** The click that ends a drag must not pick the team for a tap swap. */
  private dragged = false;

  readonly stage = computed(() => this.store.snapshot()?.stages[0] ?? null);
  readonly draw = computed(() => this.stage()?.draw ?? null);
  readonly teams = computed(() => this.store.snapshot()?.teams ?? []);
  readonly groupStage = computed(() => this.stage()?.type === 'groups');
  readonly groupCount = computed(() =>
    this.groupStage() ? Math.max(1, this.stage()?.groupCount ?? 1) : 0
  );
  readonly complete = computed(() => {
    const draw = this.draw();
    return !!draw && draw.revealed >= draw.total;
  });
  readonly revealed = computed(() => {
    const draw = this.draw();
    return draw ? draw.sequence.slice(0, draw.revealed) : [];
  });
  readonly last = computed(() => this.revealed().at(-1) ?? null);
  readonly groupSizes = computed(() => {
    const teams = this.teams().length;
    const count = this.groupCount();
    if (!count) return '';
    const small = Math.floor(teams / count);
    return teams % count ? `${small}–${small + 1}` : String(small);
  });
  /** The groups as they are drawn so far, with the number of open places. */
  readonly groups = computed(() => {
    const count = this.groupCount();
    const total = this.draw()?.total ?? this.teams().length;
    const revealed = this.revealed();
    return Array.from({ length: count }, (_, index) => {
      const teams = revealed.filter((lot) => lot.group === index).map((lot) => lot.team);
      const size = Math.floor(total / count) + (index < total % count ? 1 : 0);
      return {
        name: count === 1 ? 'Tabelle' : groupName(index),
        teams,
        open: Math.max(0, size - teams.length),
      };
    });
  });

  teamName(id: string) {
    return this.teams().find((team) => team.id === id)?.name ?? '?';
  }

  pot(id: string) {
    return this.teams().find((team) => team.id === id)?.pot ?? null;
  }

  lotGroup(group: number | null) {
    if (group === null) return null;
    return this.groupCount() === 1 ? 'Tabelle' : groupName(group);
  }

  /** "Nächstes Los: Topf 4 (3 Teams übrig)" */
  nextInfo() {
    const draw = this.draw();
    if (!draw || draw.revealed >= draw.total) return null;
    const rest = draw.sequence.slice(draw.revealed);
    const pot = this.pot(rest[0].team);
    if (pot === null || this.store.tournament()?.usePots === false) {
      return `Noch ${rest.length} ${rest.length === 1 ? 'Team' : 'Teams'} im Lostopf`;
    }
    const left = rest.filter((lot) => this.pot(lot.team) === pot).length;
    return `Nächstes Los: Topf ${pot} (${left} ${left === 1 ? 'Team' : 'Teams'} übrig)`;
  }

  publicLink() {
    const slug = this.store.tournament()?.slug;
    return slug ? publicUrl(this.location, `/${slug}/auslosung`) : null;
  }

  canSwap() {
    return this.complete() && !this.draw()?.confirmed;
  }

  async pick(team: string) {
    if (!this.canSwap() || this.dragged) return;
    const first = this.swapA();
    if (!first || first === team) {
      this.swapA.set(first === team ? null : team);
      return;
    }
    this.swapA.set(null);
    await this.store.run(() => this.api.drawSwap(this.store.id()!, first, team), 'Getauscht.');
  }

  // Drag and drop: drop a team onto another to swap them.

  /** The team below a point, other than the dragged one (marked with data-team). */
  private teamAt(point: { x: number; y: number }, dragged: string) {
    return (
      document
        .elementsFromPoint(point.x, point.y)
        .map((element) => element.closest<HTMLElement>('[data-team]')?.dataset['team'])
        .find((team) => team && team !== dragged) ?? null
    );
  }

  dragStarted(team: string) {
    this.swapA.set(null);
    this.dragging.set(team);
  }

  dragMoved(team: string, event: CdkDragMove) {
    this.dropTarget.set(this.teamAt(event.pointerPosition, team));
  }

  async dragEnded(team: string, event: CdkDragEnd) {
    const target = this.teamAt(event.dropPoint, team);
    // The team snaps back; the swap comes with the reloaded draw.
    event.source.reset();
    this.dragging.set(null);
    this.dropTarget.set(null);
    this.dragged = true;
    setTimeout(() => (this.dragged = false));
    if (target) {
      await this.store.run(() => this.api.drawSwap(this.store.id()!, team, target), 'Getauscht.');
    }
  }

  setGroupCount(count: number) {
    const stage = this.stage();
    if (stage) void this.store.run(() => this.api.updateStage(stage.id, { groupCount: count }));
  }

  setUsePots(usePots: boolean) {
    void this.store.run(() => this.api.updateTournament(this.store.id()!, { usePots }));
  }

  start() {
    void this.store.run(() => this.api.drawStart(this.store.id()!, this.mode()));
  }

  next() {
    void this.store.run(() => this.api.drawNext(this.store.id()!));
  }

  undo() {
    void this.store.run(() => this.api.drawUndo(this.store.id()!));
  }

  async confirm() {
    const result = await this.store.run(() => this.api.drawConfirm(this.store.id()!));
    if (result) this.toast.show(`Bestätigt: ${result.matches} Spiele im Spielplan.`);
  }

  async reset() {
    const text = this.draw()?.confirmed
      ? 'Auslosung zurücksetzen? Gruppen und Spielplan werden gelöscht.'
      : 'Auslosung verwerfen und neu beginnen?';
    if (!confirm(text)) return;
    await this.store.run(() => this.api.drawReset(this.store.id()!), 'Auslosung zurückgesetzt.');
  }

  numbers(from: number, to: number) {
    return Array.from({ length: to - from + 1 }, (_, index) => from + index);
  }
}
