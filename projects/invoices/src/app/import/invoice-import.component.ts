import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { ErrorUtil } from '@hvtdp/shared/utils/error.util';
import { customerKey } from '../shared/customer';
import { ImportApiService } from '../shared/import-api.service';
import {
  ImportInvoice,
  ImportMode,
  ImportResult,
  ImportServiceStatus,
} from '../shared/import.model';
import { InvoiceItem } from '../shared/invoice.model';
import { formatDate, formatMoney, itemCents, toCents, totalCents } from '../shared/money';
import { openInTab } from '../shared/open-in-tab';
import { FileGroup, groupFiles, problems, uniqueNumbers } from './import-files';

type RowStatus = 'waiting' | 'reading' | 'ready' | 'importing' | 'imported' | 'failed';

/** One uploaded invoice on its way: read, reviewed (plain draft object with ngModel), imported. */
interface ImportRow {
  id: number;
  /** The file that was read: the PDF, or its Word twin when the PDF had no text. */
  file: File;
  /** The PDF and its Word twins, in the order they are tried. */
  files: File[];
  mode: ImportMode;
  status: RowStatus;
  result: ImportResult | null;
  invoice: ImportInvoice | null;
  /** Warnings of the reading, plus numbers changed within the batch. */
  notes: string[];
  selected: boolean;
  expanded: boolean;
  /** Why reading or importing failed. */
  message: string | null;
  documentId: string | null;
}

const NO_TEXT = /keinen lesbaren Text/;

/**
 * `/import`: earlier invoices from PDF or Word files, one or a whole batch. Every file is read by Strapi (one after
 * the other, with progress), then reviewed here: what was read can be corrected, the state is "bezahlt" unless
 * changed. "Importieren" creates the checked invoices with their original document as PDF. With the import service
 * switched on in the settings, files can be read by it instead ("Erweitert": OCR + LLM), also one already read.
 */
@Component({
  selector: 'app-invoice-import',
  templateUrl: './invoice-import.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink],
})
export class InvoiceImportComponent {
  private importApi = inject(ImportApiService);
  private document = inject(DOCUMENT);

  readonly rows = signal<ImportRow[]>([]);
  readonly skipped = signal<string[]>([]);
  readonly progress = signal<{ label: string; done: number; total: number } | null>(null);
  readonly dragging = signal(false);
  /** The import service; null while unknown or switched off. */
  readonly service = signal<ImportServiceStatus | null>(null);
  readonly checkingService = signal(false);
  /** How the next files are read. */
  readonly mode = signal<ImportMode>('standard');
  private nextId = 1;

  constructor() {
    void this.checkService();
  }

  readonly money = formatMoney;
  readonly formatDate = formatDate;
  readonly problems = (row: ImportRow) => (row.status === 'ready' ? problems(row.invoice) : []);
  readonly amount = (item: InvoiceItem) => formatMoney(itemCents(item));
  readonly total = (invoice: ImportInvoice) => formatMoney(totalCents(invoice.items));
  readonly printed = (row: ImportRow) =>
    row.result?.total == null ? null : formatMoney(toCents(row.result.total));
  /** The recipient is the customer Strapi found for the printed name (else the import creates one). */
  readonly knownCustomer = (row: ImportRow) => {
    const customer = row.result?.customer;
    return !!customer && customerKey(customer.name) === customerKey(row.invoice?.recipient.name);
  };

  /** Rows that can be imported now (read, nothing missing). */
  importable() {
    return this.rows().filter((row) => row.status === 'ready' && !problems(row.invoice).length);
  }

  selectedRows() {
    return this.importable().filter((row) => row.selected);
  }

  busy() {
    return this.progress() !== null;
  }

  advancedAvailable() {
    return !!this.service()?.available;
  }

  /** Whether the service is switched on and answers; the switch falls back to Standard while it doesn't. */
  async checkService() {
    this.checkingService.set(true);
    try {
      const status = await this.importApi.serviceStatus();
      this.service.set(status.enabled ? status : null);
    } catch {
      this.service.set(null);
    } finally {
      this.checkingService.set(false);
      if (!this.advancedAvailable()) this.mode.set('standard');
    }
  }

  /** „Erweitert“ and, for a scan, the OCR confidence. */
  readBy(row: ImportRow) {
    const service = row.result?.service;
    if (row.mode !== 'advanced' || !service) return null;
    return service.source === 'ocr' && service.ocrConfidence != null
      ? `Erweitert · OCR ${Math.round(service.ocrConfidence)} %`
      : 'Erweitert';
  }

  statusOf(row: ImportRow): { label: string; tone: 'pink' | 'neutral' | 'dark' } {
    switch (row.status) {
      case 'waiting':
        return { label: 'Wartet', tone: 'neutral' };
      case 'reading':
        return { label: 'Wird gelesen …', tone: 'neutral' };
      case 'importing':
        return { label: 'Wird importiert …', tone: 'neutral' };
      case 'imported':
        return { label: 'Importiert', tone: 'dark' };
      case 'failed':
        return { label: 'Fehlgeschlagen', tone: 'pink' };
    }
    if (row.result?.duplicate) return { label: 'Schon importiert', tone: 'neutral' };
    if (problems(row.invoice).length) return { label: 'Unvollständig', tone: 'pink' };
    if (row.notes.length) return { label: 'Prüfen', tone: 'pink' };
    return { label: 'Bereit', tone: 'neutral' };
  }

  onPick(event: Event) {
    const input = event.target as HTMLInputElement;
    void this.add([...(input.files ?? [])]);
    input.value = '';
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(false);
    void this.add([...(event.dataTransfer?.files ?? [])]);
  }

  /** Reads the new files one after the other (Strapi converts Word files, which takes a moment). */
  async add(files: File[]) {
    if (!files.length || this.busy()) return;
    const { groups, skipped } = groupFiles(files);
    this.skipped.update((names) => [...names, ...skipped.map((file) => file.name)]);
    const rows = groups.map((group) => this.newRow(group, this.mode()));
    this.rows.update((existing) => [...existing, ...rows]);

    for (const [index, row] of rows.entries()) {
      this.progress.set({ label: this.readLabel(row), done: index, total: rows.length });
      // The service stopped answering: the rest of the batch is read the standard way instead of waiting for it.
      if ((await this.read(row)) === 'unreachable') this.fallBackToStandard(rows.slice(index + 1));
    }
    this.progress.set(null);
    this.applyUniqueNumbers();
  }

  /**
   * Reads a row again with the import service (e.g. a scan the standard parser couldn't read). Until it succeeds the
   * row keeps what was read and corrected; a failure only adds a note.
   */
  async readAdvanced(row: ImportRow) {
    if (this.busy() || !this.advancedAvailable()) return;
    const before = { ...row };
    row.mode = 'advanced';
    row.result = null;
    this.progress.set({ label: this.readLabel(row), done: 0, total: 1 });
    const outcome = await this.read(row);
    if (outcome !== 'read') {
      // Back to the standard result (if there was one), so it can be imported or read advanced once more.
      if (before.result || before.invoice) {
        Object.assign(row, before, {
          notes: [...before.notes, `Erweitert lesen fehlgeschlagen: ${row.message}`],
          expanded: true,
        });
      } else {
        row.mode = before.mode;
      }
      this.refresh();
    }
    if (outcome === 'unreachable') this.fallBackToStandard([]);
    this.progress.set(null);
    this.applyUniqueNumbers();
  }

  toggle(row: ImportRow) {
    row.expanded = !row.expanded;
    this.refresh();
  }

  selectAll(selected: boolean) {
    for (const row of this.importable()) row.selected = selected;
    this.refresh();
  }

  /** Re-renders after a row object changed (the rows are mutable drafts). */
  refresh() {
    this.rows.update((rows) => [...rows]);
  }

  addItem(invoice: ImportInvoice) {
    invoice.items.push({ description: '', quantity: 1, unit: null, unitPrice: 0 });
    this.refresh();
  }

  removeItem(invoice: ImportInvoice, index: number) {
    invoice.items.splice(index, 1);
    this.refresh();
  }

  remove(row: ImportRow) {
    this.rows.update((rows) => rows.filter((other) => other !== row));
  }

  /** Discards the whole list; asks first while rows that aren't imported would be lost with what was corrected. */
  removeAll() {
    const pending = this.rows().filter((row) => row.status !== 'imported').length;
    if (
      pending &&
      !confirm(
        `Import verwerfen? ${pending} noch nicht importierte ${pending === 1 ? 'Rechnung geht' : 'Rechnungen gehen'} verloren.`
      )
    ) {
      return;
    }
    this.rows.set([]);
    this.skipped.set([]);
  }

  /** Shows the document: the local file for a PDF, Strapi's conversion for a Word file. */
  async view(row: ImportRow) {
    try {
      await openInTab(this.document.defaultView, async () =>
        /\.pdf$/i.test(row.file.name) || !row.result
          ? row.file
          : this.importApi.pdf(row.result.hash)
      );
    } catch (error) {
      row.message = ErrorUtil.message(error);
      this.refresh();
    }
  }

  /** Imports the checked rows one after the other; each row shows its own result. */
  async importSelected() {
    const rows = this.selectedRows();
    for (const [index, row] of rows.entries()) {
      this.progress.set({ label: 'Importiere', done: index, total: rows.length });
      row.status = 'importing';
      row.message = null;
      this.refresh();
      try {
        const invoice = await this.importApi.create(
          row.result!.hash,
          row.result!.name,
          row.invoice!
        );
        row.status = 'imported';
        row.documentId = invoice.documentId;
        row.expanded = false;
      } catch (error) {
        row.status = 'failed';
        row.message = ErrorUtil.message(error);
        row.expanded = true;
      }
      this.refresh();
    }
    this.progress.set(null);
  }

  /** A failed import goes back to the review, e.g. after changing a taken number. */
  retry(row: ImportRow) {
    row.status = 'ready';
    row.selected = true;
    this.refresh();
  }

  /** The service isn't reachable: the switch and these waiting rows go back to Standard. */
  private fallBackToStandard(rows: ImportRow[]) {
    for (const row of rows) row.mode = 'standard';
    this.mode.set('standard');
    void this.checkService();
  }

  private readLabel(row: ImportRow) {
    return row.mode === 'advanced' ? 'Lese erweitert' : 'Lese';
  }

  private newRow(group: FileGroup, mode: ImportMode): ImportRow {
    return {
      id: this.nextId++,
      file: group.file,
      files: [group.file, ...group.alternatives],
      mode,
      status: 'waiting',
      result: null,
      invoice: null,
      notes: [],
      selected: false,
      expanded: false,
      message: null,
      documentId: null,
    };
  }

  /** Reads the row's files; `unreachable`: the import service didn't answer (no use trying its other files). */
  private async read(row: ImportRow): Promise<'read' | 'failed' | 'unreachable'> {
    row.status = 'reading';
    this.refresh();
    const { files } = row;
    // Files that couldn't be read; the row keeps showing the file its result belongs to.
    const failed: { file: File; message: string }[] = [];
    let unreachable = false;
    for (const file of files) {
      try {
        const result = await this.importApi.parse(file, row.mode);
        row.file = file;
        row.result = result;
        // A PDF without text layer: its Word twin, if there is one, has the content.
        if (result.errors.some((error) => NO_TEXT.test(error)) && file !== files.at(-1)) {
          continue;
        }
        break;
      } catch (error) {
        failed.push({ file, message: ErrorUtil.message(error) });
        if (row.mode === 'advanced' && error instanceof HttpErrorResponse && error.status === 503) {
          unreachable = true;
          break;
        }
      }
    }
    const failures = failed.map(({ file, message }) =>
      files.length > 1 ? `${file.name}: ${message}` : message
    );
    const result = row.result;
    if (!result) {
      row.status = 'failed';
      row.message = failures.join(' · ');
      row.expanded = true;
      this.refresh();
      return unreachable ? 'unreachable' : 'failed';
    }
    row.message = null;
    row.invoice = result.invoice
      ? {
          ...result.invoice,
          recipient: { ...result.invoice.recipient },
          items: result.invoice.items.map((item) => ({ ...item })),
          // Strapi links the customer by name when importing.
          customer: null,
          paymentTerm: null,
          state: 'paid',
          paidAt: result.invoice.date,
        }
      : null;
    // Missing fields are checked live (`problems`), so they disappear once filled in; the notes are the warnings.
    row.notes = [...result.warnings, ...failures.map((failure) => `Nicht lesbar: ${failure}`)];
    row.status = 'ready';
    row.selected = !result.duplicate && !problems(row.invoice).length;
    row.expanded = !row.selected;
    this.refresh();
    return 'read';
  }

  /**
   * Two files of the batch with the same printed number: the later one gets the next free number. Numbers imported
   * before in this session are taken as well.
   */
  private applyUniqueNumbers() {
    const pending = this.rows().filter((row) => row.status === 'ready' && row.invoice);
    const imported = this.rows()
      .filter((row) => row.status === 'imported' && row.invoice)
      .map((row) => row.invoice!.number);
    const changed = uniqueNumbers(
      pending.map((row) => row.invoice!),
      imported
    );
    for (const row of pending) {
      const printed = changed.get(row.invoice!);
      if (!printed) continue;
      row.notes.push(
        `Die Nummer ${printed} kommt im Stapel mehrfach vor, vorgeschlagen ist ${row.invoice!.number}.`
      );
      row.expanded = true;
    }
    this.refresh();
  }
}
