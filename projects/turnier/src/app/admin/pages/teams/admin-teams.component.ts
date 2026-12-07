import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { AdminApiService } from '../../admin-api.service';
import { AdminTeam } from '../../admin.model';
import { AdminTournamentService } from '../../admin-tournament.service';
import { AdminPageHeaderComponent } from '../../ui/page-header/admin-page-header.component';

interface TeamDraft {
  name: string;
  shortName: string;
  pot: number | null;
  contact: string;
  players: { name: string; number: number | null }[];
}

const NEW = 'new';

function draftOf(team: AdminTeam | null): TeamDraft {
  return {
    name: team?.name ?? '',
    shortName: team?.shortName ?? '',
    pot: team?.pot ?? null,
    contact: team?.contact ?? '',
    players: (team?.players ?? []).map((player) => ({ ...player })),
  };
}

/**
 * "Teams & Spieler" (design: "Turnierplaner Admin / Teams & Spieler"): list with search and pot filter, editor
 * with players. Teams can be imported from the registrations of the linked event. Once a draw exists, teams
 * can no longer be added, removed or moved to another pot (reset the draw first).
 */
@Component({
  selector: 'app-admin-teams',
  templateUrl: './admin-teams.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, AdminPageHeaderComponent, EmptyStateComponent],
})
export class AdminTeamsComponent {
  readonly store = inject(AdminTournamentService);
  private api = inject(AdminApiService);
  private toast = inject(ToastService);

  readonly search = signal('');
  readonly potFilter = signal<string>('');
  /** documentId of the team in the editor, 'new' for a new one. */
  readonly selected = signal<string | null>(null);
  readonly draft = signal<TeamDraft>(draftOf(null));

  readonly teams = computed(() => this.store.snapshot()?.teams ?? []);
  readonly drawStarted = computed(
    () => this.store.snapshot()?.stages.some((stage) => stage.draw) ?? false
  );
  readonly pots = computed(() => {
    const used = this.teams()
      .map((team) => team.pot)
      .filter((pot): pot is number => pot !== null);
    const max = Math.max(4, ...used, 0);
    return Array.from({ length: max }, (_, index) => index + 1);
  });
  readonly filtered = computed(() => {
    const query = this.search().trim().toLowerCase();
    const pot = this.potFilter();
    return this.teams().filter(
      (team) =>
        (!query || team.name.toLowerCase().includes(query)) &&
        (pot === '' || String(team.pot ?? 'none') === pot)
    );
  });
  readonly current = computed(() => {
    const id = this.selected();
    return id && id !== NEW ? (this.teams().find((team) => team.id === id) ?? null) : null;
  });

  meta(team: AdminTeam) {
    const parts = [];
    if (team.pot) parts.push(`Topf ${team.pot}${team.pot === 1 ? ' · gesetzt' : ''}`);
    parts.push(`${team.players.length} Spieler`);
    return parts.join(' · ');
  }

  open(team: AdminTeam | null) {
    this.selected.set(team?.id ?? NEW);
    this.draft.set(draftOf(team));
  }

  closeEditor() {
    this.selected.set(null);
  }

  addPlayer() {
    const players = this.draft().players;
    const next = Math.max(0, ...players.map((player) => player.number ?? 0)) + 1;
    players.push({ name: '', number: next });
  }

  removePlayer(index: number) {
    this.draft().players.splice(index, 1);
  }

  async save() {
    const draft = this.draft();
    if (!draft.name.trim()) {
      this.toast.show('Bitte gib dem Team einen Namen.', 'error');
      return;
    }
    const tournament = this.store.id()!;
    const data = {
      name: draft.name.trim(),
      shortName: draft.shortName.trim() || null,
      pot: draft.pot || null,
      contact: draft.contact.trim() || null,
      players: draft.players
        .filter((player) => player.name.trim())
        .map((player) => ({ name: player.name.trim(), number: player.number ?? null })),
    };
    const id = this.selected();
    if (id === NEW) {
      const created = await this.store.run(
        () => this.api.createTeam({ ...data, tournament }),
        'Team angelegt.'
      );
      if (created) this.open(this.teams().find((team) => team.id === created.documentId) ?? null);
    } else if (id) {
      const done = await this.store.run(() => this.api.updateTeam(id, data), 'Gespeichert.');
      if (done) this.open(this.current());
    }
  }

  async remove() {
    const team = this.current();
    if (!team || !confirm(`„${team.name}“ löschen?`)) return;
    const done = await this.store.run(() => this.api.deleteTeam(team.id), 'Team gelöscht.');
    if (done !== undefined) this.selected.set(null);
  }

  async importRegistrations() {
    const result = await this.store.run(() => this.api.importRegistrations(this.store.id()!));
    if (!result) return;
    this.toast.show(
      result.created.length
        ? `${result.created.length} ${result.created.length === 1 ? 'Team' : 'Teams'} übernommen.`
        : 'Keine neuen Anmeldungen.',
      'info'
    );
  }
}
