import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { CanteenDisplay, TournamentStatus } from '../../../../tournament/tournament.model';
import { STATUS_LABELS } from '../../../../tournament/tournament-view';
import { ClubEventSummary } from '../../../admin.model';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { FieldErrors } from '../../../field-errors';
import { RichTextEditorComponent } from '../../../ui/rich-text-editor/rich-text-editor.component';
import { AdminSheetComponent } from '../../../ui/sheet/admin-sheet.component';
import { slugify } from '../format-preview';
import { Draft } from '../settings-draft';

/** Step "Basisdaten" of the settings: name, address, date, texts, Ablauf and Spielbetrieb (fields, times). */
@Component({
  selector: 'app-settings-basis',
  templateUrl: './settings-basis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NgTemplateOutlet, RichTextEditorComponent, AdminSheetComponent],
})
export class SettingsBasisComponent {
  readonly store = inject(AdminTournamentService);

  /** Edited in place. */
  readonly draft = input.required<Draft>();
  readonly creating = input(false);
  readonly clubEvents = input<ClubEventSummary[]>([]);
  /** Invalid fields, marked red with a message. */
  readonly errors = input<FieldErrors>({});
  /** A field was edited (its error mark goes away). */
  readonly fieldChange = output<string>();

  readonly statuses = Object.entries(STATUS_LABELS) as [TournamentStatus, string][];
  /** Currencies of the Kantinenwertung (ISO code, label). */
  readonly currencies = [
    ['EUR', 'Euro (€)'],
    ['CHF', 'Schweizer Franken (CHF)'],
    ['USD', 'US-Dollar ($)'],
    ['GBP', 'Britisches Pfund (£)'],
  ] as const;
  readonly canteenDisplays: [CanteenDisplay, string][] = [
    ['amounts', 'Rangliste mit Beträgen'],
    ['ranking', 'Nur Rangliste (ohne Beträge)'],
    ['bars', 'Balken (Verhältnis, ohne Beträge)'],
  ];
  /** Once the address was edited by hand, the name no longer changes it. */
  readonly slugTouched = signal(false);
  /** Dialog "Adresse ändern" and the address typed there. */
  readonly slugDialog = signal(false);
  readonly slugDraft = signal('');
  /** Own check of the typed address, else the server's error while the address is unchanged. */
  readonly slugProblem = computed(() => {
    const slug = this.slugDraft().trim();
    if (!/^[a-z0-9-]+$/.test(slug)) return 'Nur Kleinbuchstaben, Ziffern und Bindestriche.';
    return slug === this.draft().slug ? (this.errors()['slug'] ?? null) : null;
  });

  constructor() {
    // A taken or invalid address (from saving) opens the dialog to fix it.
    effect(() => {
      if (this.errors()['slug']) untracked(() => this.openSlug());
    });
  }

  openSlug() {
    this.slugDraft.set(this.draft().slug);
    this.slugDialog.set(true);
  }

  applySlug() {
    if (this.slugProblem()) return;
    this.draft().slug = this.slugDraft().trim();
    this.slugTouched.set(true);
    this.fieldChange.emit('slug');
    this.slugDialog.set(false);
  }

  nameChanged(name: string) {
    this.fieldChange.emit('name');
    if (this.creating() && !this.slugTouched()) {
      this.draft().slug = slugify(name);
      this.fieldChange.emit('slug');
    }
  }

  addField() {
    const fields = this.draft().fields;
    fields.push({ name: `Feld ${fields.length + 1}` });
  }

  removeField(index: number) {
    this.draft().fields.splice(index, 1);
    this.fieldChange.emit('fields');
  }

  addTimeline() {
    this.draft().timeline.push({ time: '', title: '', text: '' });
  }

  removeTimeline(index: number) {
    this.draft().timeline.splice(index, 1);
  }
}
