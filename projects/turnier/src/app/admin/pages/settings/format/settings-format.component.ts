import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Sport } from '../../../../tournament/tournament.model';
import { SPORTS } from '../../../../tournament/tournament-view';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { AdminAuthService } from '../../../auth/admin-auth.service';
import {
  PlacementOption,
  StageDraft,
  assumedTeams,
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
  imports: [FormsModule],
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

  /** Supported: one group stage, one KO stage, or groups followed by KO. */
  canAddStage() {
    const stages = this.draft().stages;
    return (
      !this.store.drawn() &&
      (stages.length === 0 || (stages.length === 1 && stages[0].type === 'groups'))
    );
  }

  addStage() {
    const stages = this.draft().stages;
    stages.push(clone(stages.length ? DEFAULT_STAGES[1] : DEFAULT_STAGES[0]));
  }

  removeStage(index: number) {
    this.draft().stages.splice(index, 1);
  }

  setStageType(stage: StageDraft, type: 'groups' | 'knockout') {
    stage.type = type;
    stage.name = type === 'groups' ? 'Gruppenphase' : 'KO-Phase';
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
      knockout: preview.knockoutStart
        ? `${preview.knockoutStart} (${preview.knockoutTeams} Teams)`
        : null,
    };
  }
}
