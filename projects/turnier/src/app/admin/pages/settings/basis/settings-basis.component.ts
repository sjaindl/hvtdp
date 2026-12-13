import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { TournamentStatus } from '../../../../tournament/tournament.model';
import { STATUS_LABELS } from '../../../../tournament/tournament-view';
import { ClubEventSummary } from '../../../admin.model';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { FieldErrors } from '../../../field-errors';
import { RichTextEditorComponent } from '../../../ui/rich-text-editor/rich-text-editor.component';
import { slugify } from '../format-preview';
import { Draft } from '../settings-draft';

/** Step "Basisdaten" of the settings: name, address, date, texts, Ablauf and Spielbetrieb (fields, times). */
@Component({
  selector: 'app-settings-basis',
  templateUrl: './settings-basis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NgTemplateOutlet, RichTextEditorComponent],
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
  /** Once the address was edited by hand, the name no longer changes it. */
  readonly slugTouched = signal(false);

  nameChanged(name: string) {
    this.fieldChange.emit('name');
    if (this.creating() && !this.slugTouched()) {
      this.draft().slug = slugify(name);
      this.fieldChange.emit('slug');
    }
  }

  slugChanged() {
    this.slugTouched.set(true);
    this.fieldChange.emit('slug');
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
