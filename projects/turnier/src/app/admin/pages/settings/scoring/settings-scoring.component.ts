import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { EventType, Sport, Tiebreaker } from '../../../../tournament/tournament.model';
import { tiebreakerLabel } from '../../../../tournament/tournament-view';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { AdminAuthService } from '../../../auth/admin-auth.service';
import { eventKey } from '../format-preview';
import { Draft, clone } from '../settings-draft';
import { fixedFields, withFixedFields } from './event-rules';

const EFFECTS: { value: EventType['effect']; label: string }[] = [
  { value: 'none', label: '—' },
  { value: 'goal', label: '+1 eigenes Team' },
  { value: 'ownGoal', label: '+1 Gegner' },
];

/** Material icons offered for event types. */
const EVENT_ICONS = [
  'sports_soccer',
  'style',
  'crop_portrait',
  'adjust',
  'bolt',
  'star',
  'flag',
  'timer',
  'sports',
  'local_fire_department',
];

const ALL_UNITS = ['Tore', 'Sätze', 'Punkte', 'Legs'];

/** Score units and the sets switch that make sense per sport; "other" (Eigene) offers everything. */
const SPORT_SCORING: Record<Sport, { units: string[]; sets: boolean }> = {
  football: { units: ['Tore'], sets: false },
  darts: { units: ['Sätze', 'Legs'], sets: true },
  boccia: { units: ['Punkte'], sets: false },
  other: { units: ALL_UNITS, sets: true },
};

/** Value of the statistic picker that opens the name field for a new list. */
const NEW_LIST = '_new';

/** Value of the "add event type" picker for a type of one's own. */
const CUSTOM_TYPE = '_custom';

/** Step "Wertung" of the settings: event types, points, score unit and the tiebreakers. */
@Component({
  selector: 'app-settings-scoring',
  templateUrl: './settings-scoring.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
})
export class SettingsScoringComponent {
  readonly store = inject(AdminTournamentService);
  private auth = inject(AdminAuthService);
  private injector = inject(Injector);

  /** Edited in place. */
  readonly draft = input.required<Draft>();
  readonly creating = input(false);

  readonly effects = EFFECTS;
  readonly icons = EVENT_ICONS;
  readonly customType = CUSTOM_TYPE;
  readonly fixed = fixedFields;

  /** Index of the event type being edited; closed when the form is rebuilt. */
  readonly editingType = linkedSignal<Draft, number | null>({
    source: this.draft,
    computation: () => null,
  });
  /** The open type gets a new statistic list (its name is typed into a field below the picker). */
  readonly newList = linkedSignal({ source: this.editingType, computation: () => false });
  readonly newListValue = NEW_LIST;

  /** Units offered for the sport (the current one stays selectable even if the sport doesn't offer it). */
  scoreUnits(): string[] {
    const { scoring, sport } = this.draft();
    const units = SPORT_SCORING[sport].units;
    return units.includes(scoring.scoreUnit) ? units : [scoring.scoreUnit, ...units];
  }

  setsAllowed(): boolean {
    return SPORT_SCORING[this.draft().sport].sets;
  }

  tiebreakerName(tiebreaker: Tiebreaker) {
    if (tiebreaker === 'scored') {
      const unit = this.draft().scoring.scoreUnit;
      return unit === 'Tore' ? 'Geschossene Tore' : `Erzielte ${unit}`;
    }
    const name = tiebreakerLabel(tiebreaker, this.draft().scoring.scoreUnit);
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  availableTiebreakers() {
    const all = this.auth.presets()?.tiebreakers ?? [
      'diff',
      'scored',
      'headToHead',
      'wins',
      'legs',
      'fairPlay',
      'lots',
    ];
    const { tiebreakers, scoring, eventTypes } = this.draft();
    const relevant = (entry: Tiebreaker) =>
      (entry !== 'legs' || scoring.setsMode) &&
      (entry !== 'fairPlay' || eventTypes.some((type) => (type.penaltyPoints ?? 0) > 0));
    return all.filter(
      (entry) => entry !== 'points' && !tiebreakers.includes(entry) && relevant(entry)
    );
  }

  moveTiebreaker(index: number, by: -1 | 1) {
    const list = this.draft().tiebreakers;
    const target = index + by;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
  }

  addTiebreaker(value: string) {
    if (value) this.draft().tiebreakers.push(value as Tiebreaker);
  }

  removeTiebreaker(index: number) {
    this.draft().tiebreakers.splice(index, 1);
  }

  /**
   * Statistic lists to choose from for the type at `index`: those of the other types and of the sport
   * template, plus its own. Types with the same list are counted together on the statistics page.
   */
  statLists(index: number): string[] {
    const { sport, eventTypes } = this.draft();
    const preset = this.auth.presets()?.presets[sport]?.eventTypes ?? [];
    const names = [...eventTypes.filter((_, i) => i !== index || !this.newList()), ...preset].map(
      (type) => type.stat?.trim()
    );
    return [...new Set(names.filter((name): name is string => !!name))];
  }

  chooseList(type: EventType, index: number, value: string) {
    const isNew = value === NEW_LIST;
    this.newList.set(isNew);
    type.stat = isNew ? '' : value || null;
    if (isNew) {
      afterNextRender(() => document.getElementById(`type-stat-new-${index}`)?.focus(), {
        injector: this.injector,
      });
    }
  }

  /** Types of the sport template the tournament doesn't have (e.g. one added to the template later). */
  missingPresetTypes(): EventType[] {
    const { sport, eventTypes } = this.draft();
    const preset = this.auth.presets()?.presets[sport]?.eventTypes ?? [];
    return preset.filter((type) => !eventTypes.some((own) => own.key === type.key));
  }

  addFromPicker(value: string) {
    if (value === CUSTOM_TYPE) {
      this.addEventType();
      return;
    }
    const type = this.missingPresetTypes().find((entry) => entry.key === value);
    if (type) this.draft().eventTypes.push(withFixedFields(clone(type)));
  }

  addEventType() {
    const types = this.draft().eventTypes;
    types.push({
      key: eventKey(
        'Ereignis',
        types.map((type) => type.key)
      ),
      label: 'Ereignis',
      icon: 'star',
      color: '#e60076',
      effect: 'none',
      stat: null,
      penaltyPoints: 0,
    });
    this.editingType.set(types.length - 1);
  }

  removeEventType(index: number) {
    this.draft().eventTypes.splice(index, 1);
    this.editingType.set(null);
  }

  effectLabel(effect: EventType['effect']) {
    return EFFECTS.find((entry) => entry.value === effect)?.label ?? '—';
  }
}
