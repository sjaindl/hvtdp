import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { InvoiceApiService, SettingsDraft } from '../shared/invoice-api.service';
import { InvoiceSettings, NumberReset, PaymentTerm, Vocabulary } from '../shared/invoice.model';
import { today } from '../shared/money';
import {
  PLACEHOLDERS,
  RESETS,
  RESET_OPTIONS,
  allowedResets,
  formatNumber,
  schemeRefusal,
  valuesOf,
} from '../shared/numbering';

/** One list of the vocabulary on the page; `itemHeader` is two of them (`index` 0 and 1). */
interface WordList {
  id: string;
  key: keyof Vocabulary;
  index?: 0 | 1;
  label: string;
  hint: string;
  /** The import can't do without it (Strapi refuses an empty list). */
  required?: boolean;
}

/** In the order of an invoice; hints after the comments in the Strapi repo's `vocabulary.js`. */
const WORD_LISTS: WordList[] = [
  {
    id: 'number',
    key: 'number',
    label: 'Rechnungsnummer',
    hint: 'Beschriftung vor der Nummer, z. B. „Rechnung Nr.“.',
    required: true,
  },
  {
    id: 'date',
    key: 'date',
    label: 'Rechnungsdatum',
    hint: 'Beschriftung vor dem Datum.',
    required: true,
  },
  {
    id: 'serviceDate',
    key: 'serviceDate',
    label: 'Leistungsdatum',
    hint: 'Beschriftung vor dem Leistungsdatum.',
  },
  { id: 'subject', key: 'subject', label: 'Betreff', hint: 'Beschriftung vor dem Betreff.' },
  {
    id: 'salutation',
    key: 'salutation',
    label: 'Anrede',
    hint: 'Anfang der Anrede; „Sehr geehrte“ findet auch „Sehr geehrter Herr …“.',
  },
  {
    id: 'recipientPrefix',
    key: 'recipientPrefix',
    label: 'Vor dem Empfänger',
    hint: 'Zeilen über dem Namen, die nicht dazugehören, z. B. „Firma“, „Herrn“.',
  },
  {
    id: 'recipientAddition',
    key: 'recipientAddition',
    label: 'Adresszusatz',
    hint: 'Zeilen zwischen Name und Straße, z. B. „z. H.“, „Abteilung“.',
  },
  {
    id: 'itemHeader-0',
    key: 'itemHeader',
    index: 0,
    label: 'Tabellenkopf: Beschreibung',
    hint: 'Eine Zeile mit einem dieser Wörter und einem der Mengen-Spalte beginnt die Positionen.',
    required: true,
  },
  {
    id: 'itemHeader-1',
    key: 'itemHeader',
    index: 1,
    label: 'Tabellenkopf: Menge',
    hint: 'Spaltenüberschrift der Menge.',
    required: true,
  },
  {
    id: 'afterItems',
    key: 'afterItems',
    label: 'Nach der Tabelle',
    hint: 'Beschriftungen, an denen die Positionen enden (neben Zahlungsziel und Gesamtbetrag).',
  },
  {
    id: 'paymentTerms',
    key: 'paymentTerms',
    label: 'Zahlungsziel',
    hint: 'Beschriftung vor den Zahlungsbedingungen.',
  },
  {
    id: 'total',
    key: 'total',
    label: 'Gesamtbetrag',
    hint: 'Die erste vorhandene in dieser Reihenfolge zählt: die Endsumme vor Zwischensummen.',
    required: true,
  },
  {
    id: 'currency',
    key: 'currency',
    label: 'Währung',
    hint: 'Zeichen oder Kürzel neben den Beträgen.',
    required: true,
  },
];

const draftOf = (settings: InvoiceSettings): SettingsDraft => ({
  ...settings,
  paymentTerm: settings.paymentTerm?.documentId ?? null,
  fileNamePattern: settings.fileNamePattern ?? '',
  vocabulary: structuredClone(settings.vocabulary),
});

/**
 * `/einstellungen`: the defaults for new invoices, the number scheme (pattern, when the counter starts again, PDF
 * name; preview with today's date) and the words the import looks for. Plain draft object with ngModel; Strapi checks
 * scheme and vocabulary again on save.
 */
@Component({
  selector: 'app-settings',
  templateUrl: './settings.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, EmptyStateComponent],
})
export class SettingsComponent {
  private api = inject(InvoiceApiService);
  private toast = inject(ToastService);

  readonly draft = signal<SettingsDraft | null>(null);
  readonly terms = signal<PaymentTerm[]>([]);
  readonly failed = signal(false);
  readonly busy = signal(false);
  /** The word being typed per list (`WordList.id`). */
  readonly newWords: Record<string, string> = {};
  /** The resets the pattern allowed before its last change (see patternChanged). */
  private allowedBefore: NumberReset[] = [];

  readonly wordLists = WORD_LISTS;
  readonly placeholders = PLACEHOLDERS;
  readonly resets = RESETS;
  readonly resetOptions = RESET_OPTIONS;
  readonly allowedResets = allowedResets;
  readonly schemeProblem = schemeRefusal;

  constructor() {
    void this.load();
  }

  async load() {
    this.failed.set(false);
    try {
      const [settings, terms] = await Promise.all([this.api.settings(), this.api.paymentTerms()]);
      this.terms.set(terms);
      this.setDraft(draftOf(settings));
    } catch (error) {
      this.failed.set(true);
      this.toast.showError('Einstellungen konnten nicht geladen werden.', error);
    }
  }

  /** Active terms, plus the current default even if it was deactivated since. */
  termOptions(draft: SettingsDraft) {
    return this.terms().filter((term) => term.active || term.documentId === draft.paymentTerm);
  }

  /** The first number of today's period and its PDF name, or null while the scheme is wrong. */
  example(draft: SettingsDraft) {
    if (schemeRefusal(draft)) return null;
    const values = valuesOf(today(), 1);
    const number = formatNumber(draft.numberPattern, values);
    const file = draft.fileNamePattern?.trim()
      ? formatNumber(draft.fileNamePattern, values)
      : number.replace(/[^\p{L}\d.-]+/gu, '_');
    return { number, file: `${file}.pdf` };
  }

  /**
   * Puts `token` at the cursor of the input, caret after it. Written into the field itself (an `input` event updates
   * ngModel right away), so typing on at once can't race the next render.
   */
  insert(input: HTMLInputElement, token: string) {
    const end = input.value.length;
    input.setRangeText(token, input.selectionStart ?? end, input.selectionEnd ?? end, 'end');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  }

  /**
   * The reset follows the pattern: the finest one it allows, unless another allowed one was chosen (a reset the
   * pattern no longer allows is replaced too).
   */
  patternChanged(draft: SettingsDraft) {
    const allowed = allowedResets(draft.numberPattern);
    if (!allowed.includes(draft.numberReset) || draft.numberReset === this.allowedBefore[0]) {
      draft.numberReset = allowed[0];
    }
    this.allowedBefore = allowed;
  }

  words(draft: SettingsDraft, list: WordList): string[] {
    const value = draft.vocabulary[list.key];
    return list.index === undefined ? (value as string[]) : (value as string[][])[list.index];
  }

  /** Adds the typed word to the list's end (case ignored when it is there already). */
  addWord(draft: SettingsDraft, list: WordList) {
    const word = (this.newWords[list.id] ?? '').replace(/\s+/g, ' ').trim();
    this.newWords[list.id] = '';
    const words = this.words(draft, list);
    if (word && !words.some((other) => other.toLowerCase() === word.toLowerCase()))
      words.push(word);
    this.refresh();
  }

  removeWord(draft: SettingsDraft, list: WordList, word: string) {
    const words = this.words(draft, list);
    words.splice(words.indexOf(word), 1);
    this.refresh();
  }

  /** What keeps the draft from being saved, or null. */
  problem(draft: SettingsDraft) {
    const scheme = schemeRefusal(draft);
    if (scheme) return scheme;
    const empty = WORD_LISTS.find((list) => list.required && !this.words(draft, list).length);
    return empty ? `Vokabular: „${empty.label}“ braucht mindestens einen Eintrag.` : null;
  }

  async save() {
    const draft = this.draft();
    if (!draft) return;
    // A word typed but not added yet counts.
    for (const list of WORD_LISTS) if (this.newWords[list.id]?.trim()) this.addWord(draft, list);
    const problem = this.problem(draft);
    if (problem) {
      this.toast.show(problem, 'error');
      return;
    }
    this.busy.set(true);
    try {
      this.setDraft(draftOf(await this.api.saveSettings(draft)));
      this.toast.show('Gespeichert');
    } catch (error) {
      this.toast.showError('Speichern fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
  }

  private setDraft(draft: SettingsDraft) {
    this.allowedBefore = allowedResets(draft.numberPattern);
    this.draft.set(draft);
  }

  /** Re-renders after the draft object changed. */
  private refresh() {
    this.draft.update((draft) => (draft ? { ...draft } : draft));
  }
}
