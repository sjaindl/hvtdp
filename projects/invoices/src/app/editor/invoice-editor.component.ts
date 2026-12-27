import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { InvoiceApiService } from '../shared/invoice-api.service';
import {
  Invoice,
  InvoiceDraft,
  InvoiceItem,
  InvoiceSettings,
  InvoiceState,
  Recipient,
  STATE_LABELS,
  fiscalYearOf,
} from '../shared/invoice.model';
import { formatDate, formatMoney, itemCents, toCents, today, totalCents } from '../shared/money';
import { openInTab } from '../shared/open-in-tab';

const emptyItem = (): InvoiceItem => ({ description: '', quantity: 1, unit: null, unitPrice: 0 });

/** A copy of an invoice's content as a new draft (dated today). */
const draftOf = (invoice: Invoice, date = today()): InvoiceDraft => ({
  date,
  serviceDate: date,
  subject: invoice.subject ?? '',
  salutation: invoice.salutation ?? '',
  intro: invoice.intro ?? '',
  paymentTerms: invoice.paymentTerms ?? '',
  recipient: { ...invoice.recipient },
  items: invoice.items.map((item) => ({ ...item })),
});

/**
 * One invoice: `/neu` (optionally `?von=<documentId>` to start from a copy) and `/:documentId`. A draft is
 * edited here (plain draft object with ngModel) and previewed as PDF; „Ausstellen“ gives it its number and
 * locks it. An issued invoice is read-only: PDF, paid / open again, cancel.
 */
@Component({
  selector: 'app-invoice-editor',
  templateUrl: './invoice-editor.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink],
})
export class InvoiceEditorComponent {
  private api = inject(InvoiceApiService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private document = inject(DOCUMENT);

  /** Route parameter; missing on `/neu`. */
  readonly documentId = input<string>();
  /** `/neu?von=…`: start from a copy of that invoice. */
  readonly von = input<string>();

  readonly invoice = signal<Invoice | null>(null);
  readonly draft = signal<InvoiceDraft | null>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  /** Earlier recipients by name (latest first) for the name field's suggestions. */
  readonly recipients = signal<Recipient[]>([]);

  readonly state = computed<InvoiceState>(() => this.invoice()?.state ?? 'draft');
  readonly readonly = computed(() => this.state() !== 'draft');
  /** The years an invoice of `date` can count to: its own, or the year before. */
  readonly fiscalYears = (date: string) => {
    const year = Number(date.slice(0, 4));
    return year ? [year, year - 1] : [];
  };
  readonly fiscalYearOf = fiscalYearOf;
  readonly title = computed(() => {
    const invoice = this.invoice();
    if (!invoice) return 'Neue Rechnung';
    return invoice.number ? `Rechnung ${invoice.number}` : 'Entwurf';
  });

  readonly labels = STATE_LABELS;
  readonly formatDate = formatDate;
  readonly money = formatMoney;
  readonly itemCents = itemCents;
  readonly totalCents = totalCents;

  /** Counts the loads, so a slower earlier one doesn't overwrite the current invoice. */
  private loads = 0;

  constructor() {
    // The router reuses this component between URLs of the same route (e.g. Back from /B to /A): load again.
    effect(() => {
      const documentId = this.documentId();
      const von = this.von();
      untracked(() => void this.load(documentId, von));
    });
  }

  private async load(documentId: string | undefined, von: string | undefined) {
    const load = ++this.loads;
    this.invoice.set(null);
    this.draft.set(null);
    this.error.set(null);
    try {
      if (documentId) {
        const invoice = await this.api.get(documentId);
        if (load !== this.loads) return;
        this.invoice.set(invoice);
        this.draft.set({
          ...draftOf(invoice, invoice.date),
          serviceDate: invoice.serviceDate,
          fiscalYear: invoice.fiscalYear ?? null,
        });
      } else {
        const draft = von
          ? draftOf(await this.api.get(von))
          : this.fromSettings(await this.api.settings());
        if (load !== this.loads) return;
        this.draft.set(draft);
      }
      if (!this.readonly()) void this.loadRecipients();
    } catch (error) {
      if (load !== this.loads) return;
      this.error.set('Die Rechnung konnte nicht geladen werden.');
      this.toast.showError('Die Rechnung konnte nicht geladen werden.', error);
    }
  }

  private fromSettings(settings: InvoiceSettings): InvoiceDraft {
    const date = today();
    return {
      date,
      serviceDate: date,
      subject: settings.subject ?? '',
      salutation: settings.salutation ?? '',
      intro: settings.intro ?? '',
      paymentTerms: settings.paymentTerms ?? '',
      recipient: { name: '' },
      items: [{ ...emptyItem(), description: settings.subject ?? '' }],
    };
  }

  private async loadRecipients() {
    try {
      this.recipients.set(await this.api.recipients());
    } catch {
      // Suggestions only.
    }
  }

  /** A known name fills the address fields that are still empty. */
  pickRecipient(draft: InvoiceDraft) {
    const known = this.recipients().find((r) => r.name === draft.recipient.name.trim());
    if (!known) return;
    const recipient = draft.recipient;
    for (const key of ['addition', 'street', 'zip', 'city', 'country', 'email'] as const) {
      if (!recipient[key]) recipient[key] = known[key] ?? null;
    }
  }

  addItem(draft: InvoiceDraft) {
    draft.items.push(emptyItem());
  }

  removeItem(draft: InvoiceDraft, index: number) {
    draft.items.splice(index, 1);
  }

  moveItem(draft: InvoiceDraft, index: number, by: -1 | 1) {
    const [item] = draft.items.splice(index, 1);
    draft.items.splice(index + by, 0, item);
  }

  /** What is missing before the invoice can be saved, or null. */
  private problem(draft: InvoiceDraft) {
    if (!draft.recipient.name.trim()) return 'Bitte den Empfänger eintragen.';
    if (!draft.date) return 'Bitte das Rechnungsdatum eintragen.';
    if (!draft.items.length) return 'Die Rechnung braucht mindestens eine Position.';
    if (draft.items.some((item) => !item.description.trim()))
      return 'Jede Position braucht eine Beschreibung.';
    return null;
  }

  /** Saves the draft (creates it on `/neu`); returns its documentId, or null when it couldn't be saved. */
  async save(showToast = true): Promise<string | null> {
    const created = !this.invoice();
    const documentId = await this.persist();
    // `/neu` → `/:documentId` is another route: the router replaces this component, which then loads the invoice.
    if (documentId && created) {
      await this.router.navigate(['/', documentId], { replaceUrl: true });
    }
    if (documentId && showToast) this.toast.show('Gespeichert');
    return documentId;
  }

  /** Saves the draft without leaving `/neu`; returns its documentId, or null when it couldn't be saved. */
  private async persist(): Promise<string | null> {
    const draft = this.draft();
    if (!draft || this.readonly()) return null;
    const problem = this.problem(draft);
    if (problem) {
      this.toast.show(problem, 'error');
      return null;
    }
    this.busy.set(true);
    try {
      const current = this.invoice();
      const saved = current
        ? await this.api.update(current.documentId, draft)
        : await this.api.create(draft);
      this.invoice.set({ ...saved, recipient: draft.recipient, items: draft.items });
      return saved.documentId;
    } catch (error) {
      this.toast.showError('Speichern fehlgeschlagen.', error);
      return null;
    } finally {
      this.busy.set(false);
    }
  }

  /** Opens the PDF in a new tab: the preview of the (saved) draft, or the stored PDF. */
  async openPdf() {
    try {
      await openInTab(this.document.defaultView, async () => {
        const issued = this.readonly();
        const documentId = issued ? this.invoice()?.documentId : await this.save(false);
        if (!documentId) return null;
        this.busy.set(true);
        return this.api.pdf(documentId, issued);
      });
    } catch (error) {
      this.toast.showError('PDF konnte nicht erstellt werden.', error);
    } finally {
      this.busy.set(false);
    }
  }

  async download() {
    const invoice = this.invoice();
    if (!invoice?.number) return;
    this.busy.set(true);
    try {
      const url = URL.createObjectURL(await this.api.pdf(invoice.documentId, true));
      const link = this.document.createElement('a');
      link.href = url;
      link.download = `${invoice.number.replace(/^(\d{4})(\d{2})(\d{2})(\d+)$/, '$1_$2_$3_$4')}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      this.toast.showError('Download fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
  }

  async issue() {
    const draft = this.draft();
    if (!draft) return;
    const total = this.money(totalCents(draft.items));
    if (
      !confirm(
        `Rechnung an ${draft.recipient.name || '–'} über ${total} ausstellen?\n\nSie bekommt ihre Nummer und kann danach nicht mehr geändert werden.`
      )
    ) {
      return;
    }
    // Saved and issued before leaving `/neu`: this component would be replaced by the navigation.
    const created = !this.invoice();
    const documentId = await this.persist();
    if (!documentId) return;
    this.busy.set(true);
    try {
      const issued = await this.api.issue(documentId);
      this.invoice.set({ ...issued, recipient: draft.recipient, items: draft.items });
      this.toast.show(`Rechnung ${issued.number} ausgestellt`);
    } catch (error) {
      this.toast.showError('Ausstellen fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
    // The new component loads the invoice as it is now: issued, or still the saved draft.
    if (created) await this.router.navigate(['/', documentId], { replaceUrl: true });
  }

  async setState(state: InvoiceState) {
    const invoice = this.invoice();
    if (!invoice) return;
    if (state === 'cancelled' && !confirm(`Rechnung ${invoice.number} stornieren?`)) return;
    const paidAt = state === 'paid' ? today() : null;
    this.busy.set(true);
    try {
      await this.api.setState(invoice.documentId, state, paidAt);
      this.invoice.set({ ...invoice, state, paidAt });
      this.toast.show(`Rechnung ${invoice.number}: ${this.labels[state]}`);
    } catch (error) {
      this.toast.showError('Ändern fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
  }

  async remove() {
    const invoice = this.invoice();
    if (!invoice || invoice.state !== 'draft' || !confirm('Entwurf löschen?')) return;
    this.busy.set(true);
    try {
      await this.api.remove(invoice.documentId);
      this.toast.show('Entwurf gelöscht');
      await this.router.navigate(['/']);
    } catch (error) {
      this.toast.showError('Löschen fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
  }

  /** Item amount for the table (unit price may be typed as "12,5"). */
  amount(item: InvoiceItem) {
    return formatMoney(itemCents({ ...item, unitPrice: toCents(item.unitPrice) / 100 }));
  }
}
