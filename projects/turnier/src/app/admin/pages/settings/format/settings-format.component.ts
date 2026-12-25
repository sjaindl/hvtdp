import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';

import { SPORTS } from '../../../../tournament/tournament-view';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { AdminAuthService } from '../../../auth/admin-auth.service';
import { AdminSheetComponent } from '../../../ui/sheet/admin-sheet.component';
import { PlacementMode, Sport } from '../../../../tournament/tournament.model';
import { bracketSize, firstKoRound } from '../../../../tournament/tournament-view';
import {
  KnockoutRound,
  KnockoutTemplate,
  StageDraft,
  crossOver,
  currentAdvanceRule,
  durationText,
  formatPreview,
  knockoutSetup,
  optionTeams,
  plannedTeams,
  playablePlacements,
  realGroupCount,
  startRoundChoices,
  withTemplate,
} from '../format-preview';
import { FieldErrors } from '../../../field-errors';
import { withFixedFields } from '../scoring/event-rules';
import { Draft, NEW_GROUP_STAGE, NEW_KNOCKOUT_STAGE, clone } from '../settings-draft';

/** "Viertelfinale → Platz 7, Platz 5, Halbfinale → Platz 3, Finale" */
const flowText = (rounds: KnockoutRound[]) =>
  rounds
    .map((round) => round.map((game) => game.name.replace('Spiel um ', '')).join(', '))
    .join(' → ');

/** What the format step shows for the KO stage at `index` (see `SettingsFormatComponent.knockoutInfo`). */
function knockoutInfoOf(stages: StageDraft[], index: number, teams: number) {
  const setup = knockoutSetup(stages, index, teams);
  return {
    ...setup,
    templates: setup.templates.map(({ template, rounds, matches }) => ({
      ...template,
      flow: flowText(rounds),
      matches,
    })),
    active: setup.active?.id ?? null,
    startListed: setup.starts.some((start) => start.teams === setup.teams),
    startName: firstKoRound(setup.teams),
    byes: bracketSize(setup.teams) - setup.teams,
    rule: currentAdvanceRule(stages, index),
  };
}

type KnockoutInfo = ReturnType<typeof knockoutInfoOf>;

/** Step "Format" of the settings: sport template, stages, the preview of the day and the pots switch. */
@Component({
  selector: 'app-settings-format',
  templateUrl: './settings-format.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NgTemplateOutlet, AdminSheetComponent, EmptyStateComponent],
})
export class SettingsFormatComponent {
  readonly store = inject(AdminTournamentService);
  private auth = inject(AdminAuthService);

  /** Edited in place. */
  readonly draft = input.required<Draft>();
  readonly creating = input(false);
  readonly errors = input<FieldErrors>({});

  readonly sports = Object.entries(SPORTS) as [Sport, { label: string; icon: string }][];
  readonly sportHints: Record<Sport, string> = {
    football: 'Tore, Karten',
    darts: 'Sätze & Legs',
    boccia: 'Punkte',
    other: 'frei',
  };

  /** The two ways the losers of a round reach their placement games. */
  readonly modes: { value: PlacementMode; title: string; text: string }[] = [
    {
      value: 'bracket',
      title: 'Mit Platzierungsrunde',
      text: 'Die Verlierer spielen über Kreuz weiter: die Sieger um den besseren Platz (z. B. 5), die Verlierer um den nächsten (7).',
    },
    {
      value: 'ranked',
      title: 'Direkt, gereiht',
      text: 'Die Verlierer werden nach ihrem Spiel gereiht (Reihung des Turniers, z. B. knappste Niederlage, dann mehr eigene Tore bzw. Punkte, dann Los): 1. gegen 2. um Platz 5, 3. gegen 4. um Platz 7.',
    },
  ];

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
    const stage = clone(type === 'groups' ? NEW_GROUP_STAGE : NEW_KNOCKOUT_STAGE);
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

  /**
   * "Beste X. weiter": up to 8, fewer than the groups the stage really gets (at least two teams each), the current
   * value stays selectable.
   */
  bestLimit(index: number, stage: StageDraft) {
    const groups = realGroupCount(this.draft().stages, index, this.placementTeams());
    return Math.max(Math.min(8, groups - 1), stage.advanceBest || 0);
  }

  /** Groups the stage at `index` really gets with the planned or entered teams, when fewer than set (null otherwise). */
  fewerGroups(index: number, stage: StageDraft) {
    const teams = this.previewTeams();
    if (teams < 2) return null;
    const groups = realGroupCount(this.draft().stages, index, teams);
    return groups < (stage.groupCount || 1) ? groups : null;
  }

  numbers(from: number, to: number) {
    return Array.from({ length: to - from + 1 }, (_, index) => from + index);
  }

  teamCount() {
    return this.store.snapshot()?.teams.length ?? 0;
  }

  /** Team count for the options: "Geplante Teams", else the entered teams, or an assumption while there are none. */
  placementTeams() {
    return optionTeams(
      this.draft().stages,
      this.teamCount(),
      plannedTeams(this.draft().plannedTeams)
    );
  }

  /** Team count for the preview of the day: planned or entered, not the assumption. */
  previewTeams() {
    return plannedTeams(this.draft().plannedTeams) || this.teamCount() >= 2
      ? this.placementTeams()
      : 0;
  }

  /** "Geplant für 8 Teams – 4 eingetragen, es fehlen noch 4." while registrations are missing. */
  missingTeams() {
    const planned = plannedTeams(this.draft().plannedTeams);
    const entered = this.teamCount();
    return planned && entered < planned ? { planned, entered, count: planned - entered } : null;
  }

  /** The last `knockoutInfo` per stage with the inputs it was built from: change detection runs on every keystroke. */
  private knockoutCache = new Map<number, { key: string; info: KnockoutInfo }>();

  /**
   * Everything the KO stage at `index` shows: the templates that fit (with their flow and match count), the start
   * rounds (after a group stage), the possible placement games, whether the mode matters and the rounds. Built
   * again only when the stages (names aside) or the team count change.
   */
  knockoutInfo(index: number) {
    const stages = this.draft().stages;
    const teams = this.placementTeams();
    const key = JSON.stringify([teams, stages.map((stage) => ({ ...stage, name: undefined }))]);
    const cached = this.knockoutCache.get(index);
    if (cached?.key === key) return cached.info;
    const info = knockoutInfoOf(stages, index, teams);
    this.knockoutCache.set(index, { key, info });
    return info;
  }

  /** "4 × Viertelfinale · Spiel um Platz 7" */
  roundText(round: KnockoutRound) {
    return round
      .map((game) => (game.count > 1 ? `${game.count} × ${game.name}` : game.name))
      .join(' · ');
  }

  /** Applies a KO template: the start round (via the group stage before) and the placement games with mode. */
  applyTemplate(index: number, template: KnockoutTemplate) {
    const stages = this.draft().stages;
    const applied = withTemplate(stages, index, this.placementTeams(), template);
    if (!applied) return;
    const previous = stages[index - 1];
    if (previous) {
      previous.advancePerGroup = applied[index - 1].advancePerGroup;
      previous.advanceBest = applied[index - 1].advanceBest;
    }
    stages[index].placements = applied[index].placements;
    stages[index].placementMode = template.placementMode;
  }

  /**
   * "Startrunde": sets how many teams of each group (and best of the next rank) go through, and drops placement
   * games the new start round doesn't have.
   */
  setStartRound(index: number, teams: number) {
    const stages = this.draft().stages;
    const start = startRoundChoices(stages, index, this.placementTeams()).find(
      (choice) => choice.teams === teams
    );
    if (!start) return;
    stages[index - 1].advancePerGroup = start.advancePerGroup;
    stages[index - 1].advanceBest = start.advanceBest;
    stages[index].placements = playablePlacements(stages, index, this.placementTeams());
  }

  togglePlacement(stage: StageDraft, place: number, on: boolean) {
    const rest = stage.placements.filter((entry) => entry !== place);
    stage.placements = on ? [...rest, place].sort((a, b) => a - b) : rest;
  }

  previewText() {
    const draft = this.draft();
    const preview = formatPreview(draft.stages, this.previewTeams(), {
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
    };
  }
}
