import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { TournamentStatus } from '../../../../tournament/tournament.model';
import { STATUS_LABELS } from '../../../../tournament/tournament-view';
import { ClubEventSummary } from '../../../admin.model';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { RichTextEditorComponent } from '../../../ui/rich-text-editor/rich-text-editor.component';
import { slugify } from '../format-preview';
import { Draft } from '../settings-draft';

/** Step "Basisdaten" of the settings: name, address, date, texts, Ablauf and Spielbetrieb (fields, times). */
@Component({
  selector: 'app-settings-basis',
  templateUrl: './settings-basis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RichTextEditorComponent],
})
export class SettingsBasisComponent {
  readonly store = inject(AdminTournamentService);

  /** Edited in place. */
  readonly draft = input.required<Draft>();
  readonly creating = input(false);
  readonly clubEvents = input<ClubEventSummary[]>([]);

  readonly statuses = Object.entries(STATUS_LABELS) as [TournamentStatus, string][];
  /** Once the address was edited by hand, the name no longer changes it. */
  readonly slugTouched = signal(false);

  nameChanged(name: string) {
    if (this.creating() && !this.slugTouched()) this.draft().slug = slugify(name);
  }

  addField() {
    const fields = this.draft().fields;
    fields.push({ name: `Feld ${fields.length + 1}` });
  }

  removeField(index: number) {
    this.draft().fields.splice(index, 1);
  }

  addTimeline() {
    this.draft().timeline.push({ time: '', title: '', text: '' });
  }

  removeTimeline(index: number) {
    this.draft().timeline.splice(index, 1);
  }
}
