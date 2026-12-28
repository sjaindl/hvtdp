import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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
  Address,
  Customer,
  Invoice,
  InvoiceDraft,
  InvoiceItem,
  InvoiceSettings,
  InvoiceState,
  PaymentTerm,
  STATE_LABELS,
  fiscalYearOf,
} from '../shared/invoice.model';
import { formatDate, formatMoney, itemCents, toCents, today, totalCents } from '../shared/money';
import { openInTab } from '../shared/open-in-tab';
import { formatPercent, isOverdue, issuedPayment, paymentOf } from '../shared/payment';

const emptyItem = (): InvoiceItem => ({ description: '', quantity: 1, unit: null, unitPrice: 0 });
const ADDRESS_LINES = ['addition', 'street', 'zip', 'city', 'country'] as const;
const nameKey = (name: string | null | undefined) =>
  (name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
/** The customer the invoice refers to, as far as the editor needs it. */
type LinkedCustomer = Pick<Customer, 'documentId' | 'name' | 'address'>;

/** A copy of an invoice's content as a new draft (dated today). */
const draftOf = (invoice: Invoice, date = today()): InvoiceDraft => ({
  date,
  serviceDate: date,
  subject: invoice.subject ?? '',
  salutation: invoice.salutation ?? '',
  intro: invoice.intro ?? '',
  customer: invoice.customer?.documentId ?? null,
  paymentTerm: invoice.paymentTerm?.documentId ?? null,
  recipient: { ...invoice.recipient },
  items: invoice.items.map((item) => ({ ...item })),
});

/**
 * One invoice: `/neu` (optionally `?von=<documentId>` to start from a copy, `?kunde=<documentId>` for a customer)
 * and `/:documentId`. A draft is
 * edited here (plain draft object with ngModel) and previewed as PDF; „Ausstellen“ gives it its number and
 * locks it. An issued invoice is read-only: PDF, paid / open again, cancel.
 *
 * The recipient's name searches the customers: picking one copies its name, address and payment term into the
 * draft; a new name becomes a customer when the draft is saved (Strapi). The draft's address never changes the
 * customer by itself, only with „Beim Kunden speichern“.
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
  /** `/neu?kunde=…`: a new invoice to that customer. */
  readonly kunde = input<string>();

  readonly invoice = signal<Invoice | null>(null);
  readonly draft = signal<InvoiceDraft | null>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  /** Customers matching the typed name (the name field's suggestions). */
  readonly suggestions = signal<Customer[]>([]);
  /** The customer the draft refers to; null for a new name. */
  readonly customer = signal<LinkedCustomer | null>(null);
  /** All payment terms; the select offers the active ones and the draft's own. */
  readonly terms = signal<PaymentTerm[]>([]);
  private searches = 0;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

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
  readonly formatPercent = formatPercent;
  readonly overdue = computed(() => {
    const invoice = this.invoice();
    return !!invoice && isOverdue(invoice, today());
  });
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
      const kunde = this.kunde();
      untracked(() => void this.load(documentId, von, kunde));
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.searchTimer));
  }

  private async load(
    documentId: string | undefined,
    von: string | undefined,
    kunde: string | undefined
  ) {
    const load = ++this.loads;
    this.invoice.set(null);
    this.draft.set(null);
    this.customer.set(null);
    this.suggestions.set([]);
    this.error.set(null);
    try {
      if (documentId) {
        const invoice = await this.api.get(documentId);
        if (load !== this.loads) return;
        this.invoice.set(invoice);
        this.customer.set(invoice.customer ?? null);
        this.draft.set({
          ...draftOf(invoice, invoice.date),
          serviceDate: invoice.serviceDate,
          fiscalYear: invoice.fiscalYear ?? null,
        });
      } else if (von) {
        const source = await this.api.get(von);
        if (load !== this.loads) return;
        this.customer.set(source.customer ?? null);
        this.draft.set(draftOf(source));
      } else {
        const [settings, customer] = await Promise.all([
          this.api.settings(),
          kunde ? this.api.customer(kunde) : null,
        ]);
        if (load !== this.loads) return;
        const draft = this.fromSettings(settings);
        if (customer) this.pickCustomer(draft, customer);
        this.draft.set(draft);
      }
      if (!this.readonly()) void this.loadTerms();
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
      customer: null,
      paymentTerm: settings.paymentTerm?.documentId ?? null,
      recipient: { name: '' },
      items: [{ ...emptyItem(), description: settings.subject ?? '' }],
    };
  }

  private async loadTerms() {
    try {
      this.terms.set(await this.api.paymentTerms());
    } catch {
      // The select then only shows the draft's own term.
    }
  }

  /** The terms to choose from: the active ones, and the draft's own even if it was deactivated since. */
  termOptions(draft: InvoiceDraft): PaymentTerm[] {
    const own = this.invoice()?.paymentTerm;
    const terms = this.terms().length ? this.terms() : own ? [own] : [];
    return terms.filter((term) => term.active || term.documentId === draft.paymentTerm);
  }

  /** The payment terms as the PDF will show them: written on an issued invoice, else from the chosen term. */
  payment(draft: InvoiceDraft) {
    const invoice = this.invoice();
    if (invoice && this.readonly()) return issuedPayment(invoice);
    const term =
      this.terms().find((t) => t.documentId === draft.paymentTerm) ??
      (invoice?.paymentTerm?.documentId === draft.paymentTerm ? invoice?.paymentTerm : null);
    return paymentOf(term, draft.date, draft.items);
  }

  /** Typing a name: the draft no longer refers to a customer of another name; suggestions follow. */
  onNameInput(draft: InvoiceDraft, name: string) {
    draft.recipient.name = name;
    if (draft.customer && nameKey(name) !== nameKey(this.customer()?.name)) {
      draft.customer = null;
      this.customer.set(null);
    }
    clearTimeout(this.searchTimer);
    const search = ++this.searches;
    if (name.trim().length < 2) {
      this.suggestions.set([]);
      return;
    }
    this.searchTimer = setTimeout(async () => {
      try {
        const found = await this.api.searchCustomers(name);
        if (search === this.searches) this.suggestions.set(found);
      } catch {
        // Suggestions only.
      }
    }, 200);
  }

  /** A name chosen from the suggestions (or typed exactly) picks that customer. */
  onNameChange(draft: InvoiceDraft) {
    const known = this.suggestions().find(
      (customer) => nameKey(customer.name) === nameKey(draft.recipient.name)
    );
    if (known && known.documentId !== draft.customer) this.pickCustomer(draft, known);
  }

  /** Copies the customer's name, address and payment term into the draft. */
  pickCustomer(draft: InvoiceDraft, customer: Customer) {
    draft.customer = customer.documentId;
    draft.recipient = { name: customer.name, ...this.addressOf(customer.address) };
    if (customer.paymentTerm) draft.paymentTerm = customer.paymentTerm.documentId;
    this.customer.set(customer);
  }

  /** A typed name that is no customer yet (Strapi creates it on save). */
  isNewCustomer(draft: InvoiceDraft) {
    const name = nameKey(draft.recipient.name);
    return (
      !!name &&
      !draft.customer &&
      !this.suggestions().some((customer) => nameKey(customer.name) === name)
    );
  }

  /** The draft's address differs from the customer's (offer to save it there). */
  addressDiffers(draft: InvoiceDraft) {
    const customer = this.customer();
    if (!customer || this.readonly()) return false;
    const stored = this.addressOf(customer.address);
    return ADDRESS_LINES.some((key) => (draft.recipient[key] ?? '') !== (stored[key] ?? ''));
  }

  /** Saves the draft's address at the customer, keeping its other fields. */
  async saveAddressToCustomer(draft: InvoiceDraft) {
    const linked = this.customer();
    if (!linked) return;
    this.busy.set(true);
    try {
      const customer = await this.api.customer(linked.documentId);
      const saved = await this.api.saveCustomer(
        {
          name: customer.name,
          address: this.addressOf(draft.recipient),
          email: customer.email,
          notes: customer.notes,
          paymentTerm: customer.paymentTerm?.documentId ?? null,
        },
        customer.documentId
      );
      this.customer.set(saved);
      this.toast.show(`Adresse bei ${saved.name} gespeichert`);
    } catch (error) {
      this.toast.showError('Speichern beim Kunden fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
  }

  private addressOf(address: Address | null | undefined): Address {
    return Object.fromEntries(ADDRESS_LINES.map((key) => [key, address?.[key] ?? null]));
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
      // A new name is a customer now.
      if (saved.customer) {
        draft.customer = saved.customer.documentId;
        this.customer.set(saved.customer);
      }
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
