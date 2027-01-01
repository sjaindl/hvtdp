import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { PaymentTermApiService, PaymentTermDraft } from '../shared/payment-term-api.service';
import { PaymentTerm } from '../shared/payment-term.model';
import { today } from '../shared/money';
import { paymentOf, termSummary } from '../shared/payment';

/** One term on the page: the saved one (none while new) and its draft (plain object with ngModel). */
interface TermRow {
  id: number;
  term: PaymentTerm | null;
  draft: PaymentTermDraft;
  expanded: boolean;
}

/** An invoice of € 100 dated today, for the example text. */
const EXAMPLE_ITEMS = [{ description: '', quantity: 1, unitPrice: 100 }];

const draftOf = (term: PaymentTerm | null): PaymentTermDraft => ({
  name: term?.name ?? '',
  dueDays: term?.dueDays ?? 30,
  discountPercent: term?.discountPercent ?? null,
  discountDays: term?.discountDays ?? null,
  text: term?.text ?? null,
  active: term?.active ?? true,
});

const filled = (value: number | string | null | undefined) =>
  value !== null && value !== undefined && String(value).trim() !== '';

/**
 * `/zahlungsbedingungen`: the payment terms to choose from in the editor. Due in N days, optionally Skonto within
 * fewer days; the PDF shows the term's own text or one generated from the days (example below each term). A term in
 * use can't be deleted, only deactivated: issued invoices keep the text they were issued with.
 */
@Component({
  selector: 'app-payment-terms',
  templateUrl: './payment-terms.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, EmptyStateComponent],
})
export class PaymentTermsComponent {
  private termApi = inject(PaymentTermApiService);
  private toast = inject(ToastService);

  readonly rows = signal<TermRow[] | null>(null);
  readonly failed = signal(false);
  readonly busy = signal(false);
  private nextId = 1;

  readonly summary = termSummary;

  constructor() {
    void this.load();
  }

  async load() {
    this.failed.set(false);
    try {
      const terms = await this.termApi.list();
      this.rows.set(terms.map((term) => this.rowOf(term)));
    } catch (error) {
      this.failed.set(true);
      this.toast.showError('Zahlungsbedingungen konnten nicht geladen werden.', error);
    }
  }

  /** The text the PDF shows for an invoice of € 100 dated today. */
  example(draft: PaymentTermDraft) {
    if (this.problem(draft)) return null;
    return paymentOf(
      {
        ...draft,
        documentId: '',
        discountDays: filled(draft.discountDays) ? Number(draft.discountDays) : null,
      },
      today(),
      EXAMPLE_ITEMS
    )?.text;
  }

  add() {
    const row: TermRow = { id: this.nextId++, term: null, draft: draftOf(null), expanded: true };
    this.rows.update((rows) => [row, ...(rows ?? [])]);
  }

  toggle(row: TermRow) {
    row.expanded = !row.expanded;
    this.refresh();
  }

  /** Re-renders after a row object changed (the rows are mutable drafts). */
  refresh() {
    this.rows.update((rows) => (rows ? [...rows] : rows));
  }

  /** What keeps the draft from being saved, or null. */
  problem(draft: PaymentTermDraft) {
    const due = Number(draft.dueDays);
    if (!draft.name.trim()) return 'Bitte einen Namen eintragen.';
    if (!filled(draft.dueDays) || !Number.isInteger(due) || due < 0)
      return 'Das Zahlungsziel sind ganze Tage ab 0.';
    if (filled(draft.discountPercent) !== filled(draft.discountDays))
      return 'Skonto braucht Prozent und Tage.';
    if (filled(draft.discountDays)) {
      const days = Number(draft.discountDays);
      const percent = Number(String(draft.discountPercent).replace(',', '.'));
      if (!Number.isInteger(days) || days < 0 || days > due)
        return 'Die Skontotage liegen zwischen 0 und dem Zahlungsziel.';
      if (!(percent > 0 && percent < 100)) return 'Skonto ist ein Prozentsatz über 0.';
    }
    return null;
  }

  async save(row: TermRow) {
    const problem = this.problem(row.draft);
    if (problem) {
      this.toast.show(problem, 'error');
      return;
    }
    this.busy.set(true);
    try {
      const saved = await this.termApi.save(row.draft, row.term?.documentId);
      Object.assign(row, this.rowOf(saved), { id: row.id });
      this.refresh();
      this.toast.show('Gespeichert');
    } catch (error) {
      this.toast.showError('Speichern fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
  }

  async remove(row: TermRow) {
    if (!row.term) {
      this.rows.update((rows) => rows?.filter((other) => other !== row) ?? rows);
      return;
    }
    if (!confirm(`Zahlungsbedingung ${row.term.name} löschen?`)) return;
    this.busy.set(true);
    try {
      await this.termApi.remove(row.term.documentId);
      this.rows.update((rows) => rows?.filter((other) => other !== row) ?? rows);
      this.toast.show('Gelöscht');
    } catch (error) {
      this.toast.showError('Löschen fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
  }

  private rowOf(term: PaymentTerm): TermRow {
    return { id: this.nextId++, term, draft: draftOf(term), expanded: false };
  }
}
