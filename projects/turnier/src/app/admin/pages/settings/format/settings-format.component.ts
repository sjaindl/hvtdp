import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Sport } from '../../../../tournament/tournament.model';
import { SPORTS } from '../../../../tournament/tournament-view';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { AdminAuthService } from '../../../auth/admin-auth.service';
import { AdminSheetComponent } from '../../../ui/sheet/admin-sheet.component';
import {
  PlacementOption,
  StageDraft,
  assumedTeams,
  crossOver,
  durationText,
  formatPreview,
  placementOptions,
} from '../format-preview';
import { withFixedFields } from '../scoring/event-rules';
import { DEFAULT_STAGES, Draft, clone } from '../settings-draft';

/** Step "Format" of the settings: sport template, stages, the preview of the day and the pots switch. */
@Component({
  selector: 'app-settings-format',
  templateUrl: './settings-format.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, AdminSheetComponent],
})
export class SettingsFormatComponent {
  readonly store = inject(AdminTournamentService);
  private auth = inject(AdminAuthService);

  /** Edited in place. */
  readonly draft = input.required<Draft>();
  readonly creating = input(false);

  readonly sports = Object.entries(SPORTS) as [Sport, { label: string; icon: string }][];
  readonly sportHints: Record<Sport, string> = {
    football: 'Tore, Karten',
    darts: 'Sätze & Legs',
    boccia: 'Punkte',
    other: 'frei',
  };

  chooseSport(sport: Sport) {
    const draft = this.draft();
    if (sport === draft.sport) return;
    const preset = this.auth.presets()?.presets[sport];
    const hasEvents = draft.eventTypes.length > 0 && !this.creating();
    if (
      preset &&
      hasEvents &&
      !confirm(
        `Vorlage „${SPORTS[sport].label}“ übernehmen? Wertung, Reihung und Ereignistypen werden ersetzt.`
      )
    ) {
      return;
    }
    draft.sport = sport;
    if (preset) {
      draft.scoring = clone(preset.scoring);
      draft.tiebreakers = clone(preset.tiebreakers);
      draft.eventTypes = clone(preset.eventTypes).map(withFixedFields);
    }
  }

  /**
   * Supported: a group stage, a KO stage, groups followed by KO, or two group stages (the second one filled
   * from the places of the first), optionally followed by KO. A KO stage is always the last one.
   */
  canAddStage() {
    const stages = this.draft().stages;
    return (
      !this.store.drawn() && stages.length < 3 && stages.every((stage) => stage.type === 'groups')
    );
  }

  /** Dialog "Stufe hinzufügen" (only when there is a choice). */
  readonly choosingStage = signal(false);

  /** Kinds of stage that can follow the current ones: after two group stages only KO. */
  stageChoices(): ('groups' | 'knockout')[] {
    const groupStages = this.draft().stages.filter((stage) => stage.type === 'groups').length;
    return groupStages >= 2 ? ['knockout'] : ['groups', 'knockout'];
  }

  /** "Stufe hinzufügen": a dialog to choose the kind, or right away when only KO can follow. */
  addStageClicked() {
    const choices = this.stageChoices();
    if (choices.length === 1) this.addStage(choices[0]);
    else this.choosingStage.set(true);
  }

  addStage(type: 'groups' | 'knockout') {
    const stages = this.draft().stages;
    const stage = clone(type === 'groups' ? DEFAULT_STAGES[0] : DEFAULT_STAGES[1]);
    if (type === 'groups' && stages.length) stage.name = 'Zwischenrunde';
    stages.push(stage);
    this.choosingStage.set(false);
  }

  removeStage(index: number) {
    this.draft().stages.splice(index, 1);
  }

  /** The type can be chosen for the first stage and for a second one after groups; a third is always KO. */
  canChooseType(index: number) {
    const stages = this.draft().stages;
    return index === 0 || (index === 1 && stages[0].type === 'groups');
  }

  setStageType(stage: StageDraft, type: 'groups' | 'knockout') {
    const stages = this.draft().stages;
    const index = stages.indexOf(stage);
    stage.type = type;
    stage.name = type === 'knockout' ? 'KO-Phase' : index === 0 ? 'Gruppenphase' : 'Zwischenrunde';
    // Nothing follows a KO stage.
    if (type === 'knockout') stages.splice(index + 1);
  }

  /** "Gruppe C: 1. Gruppe A · 2. Gruppe B" for a second group stage. */
  crossOverGroups(index: number) {
    return crossOver(this.draft().stages, index, this.placementTeams());
  }

  numbers(from: number, to: number) {
    return Array.from({ length: to - from + 1 }, (_, index) => from + index);
  }

  teamCount() {
    return this.store.snapshot()?.teams.length ?? 0;
  }

  /** Team count for the placement options: the entered teams, or an assumption while there are none. */
  placementTeams() {
    const teams = this.teamCount();
    return teams >= 2 ? teams : assumedTeams(this.draft().stages);
  }

  placementOptions(index: number): PlacementOption[] {
    return placementOptions(this.draft().stages, index, this.placementTeams());
  }

  /**
   * Choices for "Platzierungen ausspielen": only the final, or up to the lower place of each possible game
   * ("bis Platz 4" = Spiel um Platz 3). A saved value the current team count doesn't offer stays selectable.
   */
  placeChoices(options: PlacementOption[], current: number) {
    const values = [0, ...options.map((option) => option.place + 1)];
    if (current && !values.includes(current)) values.push(current);
    return [...new Set(values)]
      .sort((a, b) => a - b)
      .map((value) => ({ value, label: value ? `Bis Platz ${value}` : 'Keine (nur Finale)' }));
  }

  /** "um Platz 3 (Verlierer Halbfinale), um Platz 5 (3. der Gruppen)" */
  playedGames(options: PlacementOption[], until: number) {
    return options
      .filter((option) => option.place <= until)
      .map((option) => `um Platz ${option.place} (${option.hint})`)
      .join(', ');
  }

  previewText() {
    const draft = this.draft();
    const preview = formatPreview(draft.stages, this.teamCount(), {
      fields: draft.fields.length,
      // The half-time break makes every slot longer, like in the Strapi schedule.
      matchMinutes: draft.matchDuration + (draft.halves ? draft.halftimeBreak || 0 : 0),
      breakMinutes: draft.breakDuration,
    });
    if (!preview) return null;
    const [hours, minutes] = (draft.startTime || '09:00').split(':').map(Number);
    const end = hours * 60 + minutes + preview.minutes;
    const endText = `${String(Math.floor(end / 60) % 24).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
    return {
      title: `${preview.matches} Spiele · ca. ${durationText(preview.minutes)}`,
      text: `${draft.fields.length} ${draft.fields.length === 1 ? 'Feld' : 'Felder'} · ${draft.halves ? `2 × ${draft.matchDuration / 2} min + ${draft.halftimeBreak} min Halbzeit` : `${draft.matchDuration} min`} + ${draft.breakDuration} min Pause · Start ${draft.startTime || '09:00'} → Ende ca. ${endText}`,
      groupSize: preview.groupSize,
      groupSizes: preview.groupSizes,
      knockout: preview.knockoutStart
        ? `${preview.knockoutStart} (${preview.knockoutTeams} Teams)`
        : null,
    };
  }
}
