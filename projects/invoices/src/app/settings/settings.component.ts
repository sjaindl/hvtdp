import { ChangeDetectionStrategy, Component, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { PaymentTermApiService } from '../shared/payment-term-api.service';
import { SettingsApiService, SettingsDraft } from '../shared/settings-api.service';
import { ImportProvider, ImportServiceStatus } from '../shared/import.model';
import { PaymentTerm } from '../shared/payment-term.model';
import {
  Brand,
  BrandSettings,
  MailResult,
  InvoiceSettings,
  NumberReset,
  Vocabulary,
} from '../shared/settings.model';
import {
  BRANDS,
  BRAND_COLORS,
  BRAND_FIELDS,
  BrandColor,
  brandColors,
  brandOf,
  contrastWithWhite,
  isHexColor,
} from '../shared/brand';
import { BrandService } from '../shared/brand.service';
import { addressRefusal } from '../shared/import-service';
import { today } from '../shared/money';
import {
  PLACEHOLDERS,
  RESETS,
  RESET_OPTIONS,
  allowedResets,
  fileStem,
  formatNumber,
  schemeRefusal,
  trimScheme,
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

/** The longest word Strapi takes (`MAX_WORD` in its `vocabulary.js`). */
const MAX_WORD = 60;

const PROVIDER_OPTIONS: { value: ImportProvider | null; label: string }[] = [
  { value: null, label: 'Standard des Dienstes' },
  { value: 'anthropic', label: 'Claude (Anthropic)' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'ollama', label: 'Ollama (lokal)' },
];

const draftOf = (settings: InvoiceSettings): SettingsDraft => ({
  ...settings,
  paymentTerm: settings.paymentTerm?.documentId ?? null,
  fileNamePattern: settings.fileNamePattern ?? '',
  vocabulary: structuredClone(settings.vocabulary),
  importServiceUrl: settings.importServiceUrl ?? '',
  importServiceKey: '',
  infoMailTo: settings.infoMailTo ?? '',
  infoMailSubject: settings.infoMailSubject ?? '',
  infoMailText: settings.infoMailText ?? '',
});
const ADDRESS = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
/** Mirrors `DEFAULT_SUBJECT`/`DEFAULT_TEXT` of the Strapi repo's mail.js (shown as placeholders). */
const MAIL_SUBJECT = 'Rechnung {nummer} an {empfaenger.name}';
const MAIL_TEXT =
  'Die Rechnung {nummer} vom {datum} an {empfaenger.name} über {summe} wurde ausgestellt (fällig: {faellig}).\n\nDas PDF ist angehängt.';

/**
 * `/einstellungen`: the defaults for new invoices, the number scheme (pattern, when the counter starts again, PDF
 * name; preview with today's date) and the words the import looks for. Plain draft object with ngModel; Strapi checks
 * scheme and vocabulary again on save.
 */
/** Label and use of each base color on the page. */
const BRAND_COLOR_TEXTS: Record<BrandColor, { label: string; hint: string }> = {
  primary: { label: 'Hauptfarbe', hint: 'Buttons, aktive Auswahl, Links' },
  header: { label: 'Kopfzeile', hint: 'Kopfzeile und Seitenhintergrund' },
  glow: { label: 'Leuchten', hint: 'Hintergrundleuchten in der Kopfzeile' },
};

@Component({
  selector: 'app-settings',
  templateUrl: './settings.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, EmptyStateComponent],
})
export class SettingsComponent implements OnDestroy {
  private termApi = inject(PaymentTermApiService);
  private settingsApi = inject(SettingsApiService);
  private toast = inject(ToastService);
  private brandService = inject(BrandService);

  readonly draft = signal<SettingsDraft | null>(null);
  /** The saved look, put back when the page is left with an unsaved preview. */
  private savedBrand: BrandSettings | null = null;
  readonly terms = signal<PaymentTerm[]>([]);
  readonly failed = signal(false);
  readonly busy = signal(false);
  /** The last „Verbindung prüfen“ (null: not checked since the service fields changed). */
  readonly serviceStatus = signal<ImportServiceStatus | null>(null);
  readonly checking = signal(false);
  readonly mailResult = signal<MailResult | null>(null);
  readonly mailTesting = signal(false);
  readonly mailSubject = MAIL_SUBJECT;
  readonly mailText = MAIL_TEXT;
  /** The word being typed per list (`WordList.id`). */
  readonly newWords: Record<string, string> = {};
  /** The reset picked in the select, null while it follows the pattern (see patternChanged). */
  private chosenReset: NumberReset | null = null;

  readonly wordLists = WORD_LISTS;
  readonly placeholders = PLACEHOLDERS;
  readonly resets = RESETS;
  readonly resetOptions = RESET_OPTIONS;
  readonly providerOptions = PROVIDER_OPTIONS;
  readonly allowedResets = allowedResets;
  readonly schemeRefusal = schemeRefusal;
  readonly brands = Object.entries(BRANDS).map(([key, brand]) => ({ key: key as Brand, ...brand }));
  readonly brandColorFields = BRAND_COLORS.map((key) => ({ key, ...BRAND_COLOR_TEXTS[key] }));
  readonly brandOf = brandOf;
  readonly brandColors = brandColors;

  constructor() {
    void this.load();
  }

  async load() {
    this.failed.set(false);
    try {
      const [settings, terms] = await Promise.all([this.settingsApi.get(), this.termApi.list()]);
      this.terms.set(terms);
      this.setDraft(draftOf(settings));
    } catch (error) {
      this.failed.set(true);
      this.toast.showError('Einstellungen konnten nicht geladen werden.', error);
    }
  }

  ngOnDestroy() {
    if (this.savedBrand) this.brandService.show(this.savedBrand);
  }

  /*
   * The look's changes go to the draft in the signal, not to the one the template passes: each preview replaces the
   * draft with a copy (refresh), and an event right after one would still hand over the one before it.
   */

  /** Picks a style with its own colors (overrides are dropped) and previews it. */
  pickBrand(brand: Brand) {
    this.changeBrand((draft) => {
      draft.brand = brand;
      for (const color of BRAND_COLORS) draft[BRAND_FIELDS[color]] = null;
    });
  }

  /** The color picker while dragging: only the preview, the draft changes on `change`. */
  previewBrandColor(color: BrandColor, value: string) {
    const draft = this.draft();
    if (draft && isHexColor(value))
      this.brandService.show({ ...draft, [BRAND_FIELDS[color]]: value });
  }

  /**
   * Overrides a color of the style ("#rrggbb"); the style's own color removes the override. Anything else is refused
   * and the field shows the color in effect again.
   */
  setBrandColor(color: BrandColor, input: HTMLInputElement) {
    const draft = this.draft();
    if (!draft) return;
    const hex = input.value.trim().toLowerCase();
    if (!isHexColor(hex)) {
      input.value = brandColors(draft)[color];
      this.toast.show('Bitte die Farbe als #rrggbb eingeben, z. B. #2563eb.', 'error');
      return;
    }
    this.changeBrand(
      (draft) => (draft[BRAND_FIELDS[color]] = hex === BRANDS[brandOf(draft)][color] ? null : hex)
    );
  }

  resetBrandColor(color: BrandColor) {
    this.changeBrand((draft) => (draft[BRAND_FIELDS[color]] = null));
  }

  isOverridden(draft: SettingsDraft, color: BrandColor) {
    return !!draft[BRAND_FIELDS[color]];
  }

  /** Whether white text on the color is hard to read (primary buttons, header). */
  lowContrast(hex: string) {
    return contrastWithWhite(hex) < 4.5;
  }

  /** Changes the draft's look and shows it in the whole app while editing (the saved one returns on leaving). */
  private changeBrand(change: (draft: SettingsDraft) => void) {
    const draft = this.draft();
    if (!draft) return;
    change(draft);
    this.brandService.show(draft);
    this.refresh();
  }

  /** Active terms, plus the current default even if it was deactivated since. */
  termOptions(draft: SettingsDraft) {
    return this.terms().filter((term) => term.active || term.documentId === draft.paymentTerm);
  }

  /** The first number of today's period and its PDF name (for a scheme without schemeRefusal). */
  example(draft: SettingsDraft) {
    const scheme = trimScheme(draft);
    const values = valuesOf(today(), 1);
    return {
      number: formatNumber(scheme.numberPattern, values),
      file: `${fileStem(scheme, values)}.pdf`,
    };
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
   * The reset follows the pattern: the one picked in the select while the pattern allows it, else the finest one it
   * allows (so a pick comes back when a part removed while typing is typed again).
   */
  patternChanged(draft: SettingsDraft) {
    const allowed = allowedResets(draft.numberPattern);
    draft.numberReset =
      this.chosenReset && allowed.includes(this.chosenReset) ? this.chosenReset : allowed[0];
  }

  resetChosen(reset: NumberReset) {
    this.chosenReset = reset;
  }

  /** Why the import service fields can't be saved, or null (Strapi's `serviceRefusal` in `import-service.js`). */
  serviceProblem(draft: SettingsDraft) {
    const url = draft.importServiceUrl?.trim();
    const refused = url && addressRefusal(url);
    if (refused) return `Erweiterter Import: ${refused}`;
    if (draft.importServiceEnabled && !url)
      return 'Erweiterter Import: bitte die Adresse des Dienstes eintragen.';
    return null;
  }

  /** Why the info mail fields can't be saved, or null (Strapi's `mailRefusal` in `mail.js`). */
  mailProblem(draft: SettingsDraft) {
    const addresses = (draft.infoMailTo ?? '').split(/[\s,;]+/).filter(Boolean);
    const wrong = addresses.find((address) => !ADDRESS.test(address));
    if (wrong) return `Info-Mail: „${wrong}“ ist keine E-Mail-Adresse.`;
    if (draft.infoMailEnabled && !addresses.length)
      return 'Info-Mail: bitte mindestens eine Empfänger-Adresse eintragen.';
    return null;
  }

  async testMail(draft: SettingsDraft) {
    this.mailTesting.set(true);
    try {
      this.mailResult.set(await this.settingsApi.testMail(draft.infoMailTo ?? ''));
    } catch (error) {
      this.toast.showError('Testmail fehlgeschlagen.', error);
    } finally {
      this.mailTesting.set(false);
    }
  }

  /** A changed address, key or provider makes the last check stale. */
  serviceChanged() {
    this.serviceStatus.set(null);
  }

  async checkService(draft: SettingsDraft) {
    this.checking.set(true);
    try {
      this.serviceStatus.set(await this.settingsApi.checkImportService(draft));
    } catch (error) {
      this.toast.showError('Prüfen fehlgeschlagen.', error);
    } finally {
      this.checking.set(false);
    }
  }

  /** Removes the stored key on save. */
  removeKey(draft: SettingsDraft) {
    draft.importServiceKey = null;
    draft.importServiceKeySet = false;
    this.serviceChanged();
    this.refresh();
  }

  words(draft: SettingsDraft, list: WordList): string[] {
    const value = draft.vocabulary[list.key];
    return list.index === undefined ? (value as string[]) : (value as string[][])[list.index];
  }

  /** Adds the typed word to the list's end (case ignored when it is there already); a too long one stays typed. */
  addWord(draft: SettingsDraft, list: WordList) {
    const word = (this.newWords[list.id] ?? '').replace(/\s+/g, ' ').trim();
    if (word.length > MAX_WORD) {
      this.toast.show(`${list.label}: höchstens ${MAX_WORD} Zeichen je Wort.`, 'error');
      return false;
    }
    this.newWords[list.id] = '';
    const words = this.words(draft, list);
    if (word && !words.some((other) => other.toLowerCase() === word.toLowerCase()))
      words.push(word);
    this.refresh();
    return true;
  }

  removeWord(draft: SettingsDraft, list: WordList, word: string) {
    const words = this.words(draft, list);
    words.splice(words.indexOf(word), 1);
    this.refresh();
  }

  /** What keeps the vocabulary from being saved, or null (the scheme's problem shows in its card). */
  vocabularyProblem(draft: SettingsDraft) {
    const empty = WORD_LISTS.find((list) => list.required && !this.words(draft, list).length);
    if (empty) return `Vokabular: „${empty.label}“ braucht mindestens einen Eintrag.`;
    const long = WORD_LISTS.find((list) =>
      this.words(draft, list).some((word) => word.length > MAX_WORD)
    );
    return long ? `Vokabular: „${long.label}“ hat ein Wort über ${MAX_WORD} Zeichen.` : null;
  }

  async save() {
    const draft = this.draft();
    if (!draft) return;
    // A word typed but not added yet counts.
    for (const list of WORD_LISTS) {
      if (this.newWords[list.id]?.trim() && !this.addWord(draft, list)) return;
    }
    const problem =
      schemeRefusal(draft) ??
      this.serviceProblem(draft) ??
      this.mailProblem(draft) ??
      this.vocabularyProblem(draft);
    if (problem) {
      this.toast.show(problem, 'error');
      return;
    }
    this.busy.set(true);
    try {
      const saved = await this.settingsApi.save(draft);
      this.setDraft(draftOf(saved));
      this.brandService.apply(saved);
      this.toast.show('Gespeichert');
    } catch (error) {
      this.toast.showError('Speichern fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
  }

  private setDraft(draft: SettingsDraft) {
    this.serviceStatus.set(null);
    this.mailResult.set(null);
    const { brand, brandPrimary, brandHeader, brandGlow } = draft;
    this.savedBrand = { brand, brandPrimary, brandHeader, brandGlow };
    // A saved reset other than the finest allowed one was picked.
    this.chosenReset =
      draft.numberReset === allowedResets(draft.numberPattern)[0] ? null : draft.numberReset;
    this.draft.set(draft);
  }

  /** Re-renders after the draft object changed. */
  private refresh() {
    this.draft.update((draft) => (draft ? { ...draft } : draft));
  }
}
