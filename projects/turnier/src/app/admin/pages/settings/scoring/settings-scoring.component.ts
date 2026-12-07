import { ChangeDetectionStrategy, Component, inject, input, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { EventType, Tiebreaker } from '../../../../tournament/tournament.model';
import { tiebreakerLabel } from '../../../../tournament/tournament-view';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { AdminAuthService } from '../../../auth/admin-auth.service';
import { eventKey } from '../format-preview';
import { Draft } from '../settings-draft';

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

  /** Edited in place. */
  readonly draft = input.required<Draft>();
  readonly creating = input(false);

  readonly effects = EFFECTS;
  readonly icons = EVENT_ICONS;
  readonly scoreUnits = ['Tore', 'Sätze', 'Punkte', 'Legs'];

  /** Index of the event type being edited; closed when the form is rebuilt. */
  readonly editingType = linkedSignal<Draft, number | null>({
    source: this.draft,
    computation: () => null,
  });

  tiebreakerName(tiebreaker: Tiebreaker) {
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
    return all.filter((entry) => entry !== 'points' && !this.draft().tiebreakers.includes(entry));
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
