import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CdkDrag } from '@angular/cdk/drag-drop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { groupName } from '../../../tournament/tournament-view';
import { AdminApiService } from '../../admin-api.service';
import { publicUrl } from '../../admin-host';
import { AdminTournamentService } from '../../admin-tournament.service';
import { AdminPageHeaderComponent } from '../../ui/page-header/admin-page-header.component';
import { SwapDrag } from '../../ui/swap-drag';
import { GroupPlacesEditorComponent } from './group-places-editor/group-places-editor.component';
import { KnockoutEditorComponent } from './knockout-editor/knockout-editor.component';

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
 * swapped by dragging or tapping them; confirming creates the groups and the whole schedule. Afterwards the places
 * of a Zwischenrunde (`GroupPlacesEditorComponent`) and the KO slots (`KnockoutEditorComponent`) can still be
 * changed.
 */
@Component({
  selector: 'app-admin-draw',
  templateUrl: './admin-draw.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    AdminPageHeaderComponent,
    CdkDrag,
    GroupPlacesEditorComponent,
    KnockoutEditorComponent,
  ],
})
export class AdminDrawComponent {
  readonly store = inject(AdminTournamentService);
  private api = inject(AdminApiService);
  private toast = inject(ToastService);
  private location = inject(DOCUMENT).location;

  readonly modes = MODES;
  readonly mode = signal<'live' | 'instant'>('live');
  /** Swapping two drawn teams (data-team) before the draw is confirmed. */
  readonly swap = new SwapDrag(
    'team',
    () => this.canSwap(),
    (a, b) => this.store.run(() => this.api.drawSwap(this.store.id()!, a, b), 'Getauscht.')
  );

  readonly stage = computed(() => this.store.snapshot()?.stages[0] ?? null);
  readonly draw = computed(() => this.stage()?.draw ?? null);
  readonly teams = computed(() => this.store.snapshot()?.teams ?? []);
  /** Teams still missing for the planned format ("Geplante Teams" in the settings); the draw uses the entered ones. */
  readonly missingTeams = computed(() => {
    const planned = this.store.snapshot()?.tournament.plannedTeams ?? null;
    const entered = this.teams().length;
    return planned && entered < planned ? { planned, entered } : null;
  });
  /** The stages that can still be changed after the draw: every KO stage and a Zwischenrunde with its places. */
  readonly editableStages = computed(() =>
    (this.store.snapshot()?.stages ?? []).filter(
      (stage) => stage.type === 'knockout' || stage.groups.some((group) => group.places?.length)
    )
  );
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
