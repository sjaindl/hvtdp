import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';

import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { AdminApiService } from '../../admin-api.service';
import { ClubEventSummary, TournamentInput } from '../../admin.model';
import { AdminTournamentService } from '../../admin-tournament.service';
import { AdminAuthService } from '../../auth/admin-auth.service';
import { FieldErrors, fieldErrorSummary, fieldErrors } from '../../field-errors';
import { AdminPageHeaderComponent } from '../../ui/page-header/admin-page-header.component';
import { AdminWizardStepsComponent } from '../../ui/wizard-steps/admin-wizard-steps.component';
import { SettingsBasisComponent } from './basis/settings-basis.component';
import {
  StageDraft,
  assumedTeams,
  optionTeams,
  plannedTeams,
  playablePlacements,
} from './format-preview';
import { SettingsFormatComponent } from './format/settings-format.component';
import { SettingsScoringComponent } from './scoring/settings-scoring.component';
import { Draft, SETTING_STEPS, STEPS, Step, clone, draftOf, emptyDraft } from './settings-draft';

const text = (value: string) => value.trim() || null;

/** Inputs of the fields on the "Basisdaten" step (`settings-basis.component.html`), focused when invalid. */
const BASIS_FIELD_IDS: Record<string, string> = {
  name: 't-name',
  slug: 't-slug',
  fields: 't-field-0',
  date: 't-date',
  startTime: 't-start',
  venue: 't-venue',
  livestreamUrl: 't-stream',
};

/**
 * "Neues Turnier" and "Einstellungen" (design: "Turnierplaner Admin / Neues Turnier – Format"): Basisdaten,
 * Format (sport template, stages, preview) and Wertung (points, tiebreakers, event types) as the first three
 * steps; Teams, Auslosung and Spielplan are the other admin pages. A new tournament is created as a draft once it
 * has stages ("Weiter" after the format step, or "Entwurf speichern"); "Weiter" from Basisdaten only checks them. Each step is its own component (`basis/`, `format/`, `scoring/`) that edits the plain draft
 * object in place with ngModel; this page saves it. The draft is rebuilt from the snapshot
 * when another tournament opens or after saving, not on every reload, so edits survive background updates;
 * saving sends only the fields changed since then, so it does not undo changes made meanwhile elsewhere
 * (status, pots on the draw page, another device).
 */
@Component({
  selector: 'app-settings',
  templateUrl: './settings.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AdminWizardStepsComponent,
    AdminPageHeaderComponent,
    SettingsBasisComponent,
    SettingsFormatComponent,
    SettingsScoringComponent,
  ],
})
export class SettingsComponent {
  readonly store = inject(AdminTournamentService);
  private api = inject(AdminApiService);
  private auth = inject(AdminAuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private injector = inject(Injector);

  /** Step from the query (`?schritt=format`). */
  readonly schritt = input<string>();
  /** Route data of `/admin/neu`. */
  readonly create = input(false);

  readonly creating = computed(() => this.create() || !this.store.id());
  readonly step = signal<Step>('basis');
  readonly draft = signal<Draft>(emptyDraft('football', undefined));
  readonly clubEvents = signal<ClubEventSummary[]>([]);
  readonly saving = signal(false);
  /** Invalid fields (own checks or Strapi's validation), marked in the form until they change. */
  readonly errors = signal<FieldErrors>({});
  /** The draft as last rebuilt from the snapshot: saving sends what differs from it. */
  private base: Draft | null = null;

  constructor() {
    effect(() => {
      // The new-tournament page edits no open tournament.
      if (this.create()) untracked(() => this.store.close());
    });
    effect(() => {
      const value = this.schritt();
      if (SETTING_STEPS.includes(value as Step)) this.step.set(value as Step);
    });
    // Rebuild the form when another tournament opens (or the new-tournament page), not on every reload.
    effect(() => {
      const id = this.store.id();
      const ready = this.store.state() === 'ready';
      untracked(() => {
        if (!id) {
          this.base = null;
          this.draft.set(emptyDraft('football', this.auth.presets()?.presets.football));
        } else if (ready) this.reset();
      });
    });
    void this.loadLookups();
  }

  private async loadLookups() {
    if (!this.auth.presets()) {
      try {
        this.auth.presets.set(await this.api.presets());
        if (this.creating() && !this.draft().name) {
          this.draft.set(
            emptyDraft(this.draft().sport, this.auth.presets()?.presets[this.draft().sport])
          );
        }
      } catch {
        // The templates only fill in a new tournament; the server applies them as well.
      }
    }
    try {
      this.clubEvents.set(await this.api.clubEvents());
      if (!this.creating()) this.resolveClubEvent();
    } catch {
      // Without the list the tournament cannot be linked to an event now.
    }
  }

  reset() {
    const snapshot = this.store.snapshot();
    if (!snapshot) return;
    const draft = draftOf(snapshot, this.clubEvents());
    this.base = clone(draft);
    this.draft.set(draft);
  }

  /** The event list arrived after the draft was built: fill in the linked event, keeping other edits. */
  private resolveClubEvent() {
    const base = this.base;
    const slug = this.store.tournament()?.clubEvent?.slug;
    const id = this.clubEvents().find((event) => event.slug === slug)?.documentId ?? '';
    if (!base || base.clubEvent === id) return;
    const draft = this.draft();
    if (draft.clubEvent === base.clubEvent) this.draft.set({ ...draft, clubEvent: id });
    base.clubEvent = id;
  }

  // Saving

  private input(draft: Draft): TournamentInput {
    return {
      name: draft.name.trim(),
      slug: draft.slug.trim(),
      sport: draft.sport,
      status: draft.status,
      date: draft.date || null,
      startTime: draft.startTime ? `${draft.startTime}:00.000` : null,
      venue: text(draft.venue),
      lead: text(draft.lead),
      description: text(draft.description),
      livestreamUrl: text(draft.livestreamUrl),
      fields: draft.fields.map((field) => field.name.trim()).filter(Boolean),
      matchDuration: draft.matchDuration || null,
      breakDuration: draft.breakDuration ?? 0,
      halves: draft.halves,
      halftimeBreak: draft.halftimeBreak ?? 0,
      lastMinuteWarning: draft.lastMinuteWarning,
      canteen: draft.canteen,
      canteenDisplay: draft.canteenDisplay,
      canteenCurrency: draft.canteenCurrency,
      usePots: draft.usePots,
      plannedTeams: plannedTeams(draft.plannedTeams),
      clubEvent: draft.clubEvent || null,
      scoring: draft.scoring,
      tiebreakers: draft.tiebreakers,
      eventTypes: draft.eventTypes.map(
        ({ key, label, icon, color, effect, stat, penaltyPoints }) => ({
          key,
          label: label.trim() || key,
          icon,
          color,
          effect,
          stat: stat?.trim() || null,
          penaltyPoints: penaltyPoints ?? 0,
        })
      ),
      timeline: draft.timeline
        .filter((item) => item.title.trim())
        .map((item) => ({
          time: item.time || null,
          title: item.title.trim(),
          text: item.text || null,
        })),
    };
  }

  /** Fields of the draft that differ from the snapshot it was built from. */
  private changes(): Partial<TournamentInput> {
    const current = this.input(this.draft());
    if (!this.base) return current;
    const before = this.input(this.base);
    return Object.fromEntries(
      Object.entries(current).filter(
        ([key, value]) =>
          JSON.stringify(value) !== JSON.stringify(before[key as keyof TournamentInput])
      )
    );
  }

  private problems({ stages = true } = {}): FieldErrors {
    const draft = this.draft();
    const errors: FieldErrors = {};
    if (!draft.name.trim()) errors['name'] = 'Bitte gib dem Turnier einen Namen.';
    if (!/^[a-z0-9-]+$/.test(draft.slug.trim()))
      errors['slug'] = 'Nur Kleinbuchstaben, Ziffern und Bindestriche.';
    if (!draft.fields.some((field) => field.name.trim()))
      errors['fields'] = 'Es braucht mindestens ein Feld.';
    if (stages && !draft.stages.length) errors['stages'] = 'Lege mindestens eine Turnierstufe an.';
    return errors;
  }

  /** Opens the step "Format" at its stages (their empty state shows the error). */
  private showStages() {
    if (this.step() !== 'format') this.goTo('format');
    afterNextRender(
      () => document.getElementById('stages-title')?.scrollIntoView({ block: 'center' }),
      { injector: this.injector }
    );
  }

  /** Marks the fields, opens the step that holds them and focuses the first one. */
  private showErrors(errors: FieldErrors) {
    this.errors.set(errors);
    const first = Object.keys(errors).find((field) => field in BASIS_FIELD_IDS);
    if (!first) {
      if (errors['stages']) this.showStages();
      return;
    }
    if (this.step() !== 'basis') this.goTo('basis');
    afterNextRender(() => document.getElementById(BASIS_FIELD_IDS[first])?.focus(), {
      injector: this.injector,
    });
  }

  clearError(field: string) {
    if (!this.errors()[field]) return;
    this.errors.update((errors) => {
      const rest = { ...errors };
      delete rest[field];
      return rest;
    });
  }

  /** Strapi refused fields (e.g. an address that is taken): mark them, word the toast. */
  private readonly onSaveError = (error: unknown) => {
    const errors = fieldErrors(error);
    if (!Object.keys(errors).length) return null;
    this.showErrors(errors);
    return fieldErrorSummary(errors);
  };

  /** Saves the tournament and (before the draw) its stages; creates it first on the new-tournament page. */
  async save(): Promise<string | null> {
    const problems = this.problems();
    if (Object.keys(problems).length) {
      this.showErrors(problems);
      this.toast.showError('Bitte prüfe die markierten Felder.', fieldErrorSummary(problems));
      return null;
    }
    this.keepAssumedTeams();
    this.saving.set(true);
    try {
      if (this.creating()) {
        const created = await this.store.run(
          async () => {
            const tournament = await this.api.createTournament(this.input(this.draft()));
            try {
              for (const [index, stage] of this.draft().stages.entries()) {
                await this.api.createStage({
                  ...this.stageInput(stage, index),
                  tournament: tournament.documentId,
                });
              }
            } catch (error) {
              // Without its stages the new tournament is removed again, so "Weiter" can simply be retried.
              await this.api.deleteTournament(tournament.documentId).catch(() => undefined);
              throw error;
            }
            return tournament;
          },
          'Turnier angelegt.',
          { onError: this.onSaveError }
        );
        if (created) this.errors.set({});
        return created?.documentId ?? null;
      }
      const id = this.store.id()!;
      const done = await this.store.run(
        async () => {
          const changes = this.changes();
          if (Object.keys(changes).length) await this.api.updateTournament(id, changes);
          if (!this.store.drawn()) await this.saveStages(id);
          return true;
        },
        'Gespeichert.',
        { onError: this.onSaveError }
      );
      if (done) {
        this.errors.set({});
        this.reset();
      }
      return done ? id : null;
    } finally {
      this.saving.set(false);
    }
  }

  /**
   * Without "Geplante Teams" and before teams are entered, the format step shows its systems for an assumed team
   * count: saved as the plan, so the chosen system stays when the first registrations come in.
   */
  private keepAssumedTeams() {
    const draft = this.draft();
    if (plannedTeams(draft.plannedTeams) || !draft.stages.length || this.enteredTeams() >= 2)
      return;
    draft.plannedTeams = assumedTeams(draft.stages);
  }

  private enteredTeams() {
    return this.creating() ? 0 : (this.store.snapshot()?.teams.length ?? 0);
  }

  /**
   * Only the placement games the stage can play with the planned (or entered) teams: Strapi refuses the draw for a
   * place without a game of its own.
   */
  private stageInput(stage: StageDraft, index: number) {
    const draft = this.draft();
    const stages = draft.stages;
    const teams = optionTeams(stages, this.enteredTeams(), plannedTeams(draft.plannedTeams));
    return {
      name: stage.name.trim() || (stage.type === 'groups' ? 'Gruppenphase' : 'KO-Phase'),
      type: stage.type,
      order: index + 1,
      groupCount: stage.type === 'groups' ? stage.groupCount : 1,
      doubleRoundRobin: stage.doubleRoundRobin,
      advancePerGroup: stage.advancePerGroup,
      advanceBest: stage.advanceBest,
      placements: stage.type === 'knockout' ? playablePlacements(stages, index, teams) : [],
      placementMode: stage.placementMode,
    };
  }

  private async saveStages(id: string) {
    const stages = this.draft().stages;
    const kept = new Set(stages.map((stage) => stage.id).filter(Boolean));
    for (const stage of this.store.snapshot()?.stages ?? []) {
      if (!kept.has(stage.id)) await this.api.deleteStage(stage.id);
    }
    for (const [index, stage] of stages.entries()) {
      const data = this.stageInput(stage, index);
      if (stage.id) await this.api.updateStage(stage.id, data);
      else await this.api.createStage({ ...data, tournament: id });
    }
  }

  /** "Speichern" in the header; a new tournament then continues on its own settings page. */
  async saveDraft() {
    const creating = this.creating();
    const id = await this.save();
    if (id && creating) {
      await this.router.navigate(['/admin', id, 'einstellungen'], {
        queryParams: { schritt: this.step() },
      });
    }
  }

  goTo(step: Step) {
    this.step.set(step);
    const id = this.store.id();
    if (id)
      void this.router.navigate(['/admin', id, 'einstellungen'], {
        queryParams: { schritt: step },
      });
  }

  async next() {
    const index = SETTING_STEPS.indexOf(this.step());
    // A new tournament is created only once it has stages: from Basisdaten it goes on to the format step unsaved.
    if (this.creating() && this.step() === 'basis') {
      const problems = this.problems({ stages: false });
      if (Object.keys(problems).length) {
        this.showErrors(problems);
        this.toast.showError('Bitte prüfe die markierten Felder.', fieldErrorSummary(problems));
        return;
      }
      this.errors.set({});
      this.goTo(SETTING_STEPS[index + 1]);
      return;
    }
    const id = await this.save();
    if (!id) return;
    if (index < SETTING_STEPS.length - 1) {
      const step = SETTING_STEPS[index + 1];
      await this.router.navigate(['/admin', id, 'einstellungen'], {
        queryParams: { schritt: step },
      });
      this.step.set(step);
    } else {
      await this.router.navigate(['/admin', id, 'teams']);
    }
  }

  back() {
    const index = SETTING_STEPS.indexOf(this.step());
    if (index > 0) this.goTo(SETTING_STEPS[index - 1]);
    else void this.router.navigate(['/admin']);
  }

  /** After the last step the setup goes on with the teams (their own page, not a step). */
  nextLabel() {
    const next = STEPS[SETTING_STEPS.indexOf(this.step()) + 1];
    return `Weiter: ${next?.label ?? 'Teams'}`;
  }
}
