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
import { Router, RouterLink, UrlTree } from '@angular/router';

import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { InvoiceApiService } from '../shared/invoice-api.service';
import { CustomerApiService } from '../shared/customer-api.service';
import { PaymentTermApiService } from '../shared/payment-term-api.service';
import { SettingsApiService } from '../shared/settings-api.service';
import { ADDRESS_LINES, addressOf, customerKey } from '../shared/customer';
import { Customer } from '../shared/customer.model';
import {
  Invoice,
  InvoiceDraft,
  InvoiceItem,
  InvoiceState,
  STATE_LABELS,
  fiscalYearOf,
} from '../shared/invoice.model';
import { PaymentTerm } from '../shared/payment-term.model';
import { InvoiceSettings, MailResult } from '../shared/settings.model';
import { formatDate, formatMoney, itemCents, toCents, today, totalCents } from '../shared/money';
import { openInTab } from '../shared/open-in-tab';
import { safeFileName } from '../shared/numbering';
import { mailError, recipients } from '../shared/mail';
import { formatPercent, isOverdue, issuedPayment, paymentOf, termChoices } from '../shared/payment';

const emptyItem = (): InvoiceItem => ({ description: '', quantity: 1, unit: null, unitPrice: 0 });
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
  private invoiceApi = inject(InvoiceApiService);
  private customerApi = inject(CustomerApiService);
  private termApi = inject(PaymentTermApiService);
  private settingsApi = inject(SettingsApiService);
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
  /** The name `suggestions` were searched for. */
  private searchedName = signal('');
  /** All payment terms; the select offers the active ones and the draft's own. */
  readonly terms = signal<PaymentTerm[]>([]);
  /** Terms known before (or without) `terms`: the invoice's, the settings' default, the customers' picked. */
  private seenTerms = signal<PaymentTerm[]>([]);
  /**
   * Where a delete returns to: the (filtered) list or the customer page the invoice was opened from, else the list.
   * Set per load (the component is reused); `/neu` hands its own on to the saved invoice.
   */
  private returnUrl = '/';
  /** Every term the editor knows, by documentId. */
  private knownTerms = computed(() => {
    const byId = new Map(this.seenTerms().map((term) => [term.documentId, term]));
    for (const term of this.terms()) byId.set(term.documentId, term);
    return [...byId.values()];
  });
  /**
   * The customer the draft was linked to and the name it had then: the link stays while the name is that one or the
   * customer's current one (a customer may have been renamed since the draft was written).
   */
  private linked: { customer: LinkedCustomer; name: string } | null = null;
  private searches = 0;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  /** The settings' info mail addresses while it is switched on (read for invoices that can get one). */
  private readonly mailTo = signal<string[]>([]);
  /** „Info-Mail senden“: an invoice issued here (not imported or cancelled), with the info mail switched on. */
  readonly canSendInfoMail = computed(
    () => this.mailable(this.invoice()) && this.mailTo().length > 0
  );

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
      untracked(() => {
        this.returnUrl = this.origin();
        void this.load(documentId, von, kunde);
      });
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
    this.link(null);
    // A search started for the previous invoice must not fill this one's suggestions.
    clearTimeout(this.searchTimer);
    this.searches++;
    this.suggestions.set([]);
    this.searchedName.set('');
    this.seenTerms.set([]);
    this.error.set(null);
    try {
      if (documentId) {
        const invoice = await this.invoiceApi.get(documentId);
        if (load !== this.loads) return;
        this.show(invoice);
      } else if (von) {
        const source = await this.invoiceApi.get(von);
        if (load !== this.loads) return;
        this.link(source.customer ?? null, source.recipient.name);
        this.seeTerm(source.paymentTerm);
        this.draft.set(draftOf(source));
      } else {
        const [settings, customer] = await Promise.all([
          this.settingsApi.get(),
          kunde ? this.customerApi.get(kunde) : null,
        ]);
        if (load !== this.loads) return;
        const draft = this.fromSettings(settings);
        this.seeTerm(settings.paymentTerm);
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

  /** Shows `invoice` as loaded: the invoice, its customer, term and the draft made from it. */
  private show(invoice: Invoice) {
    this.invoice.set(invoice);
    this.link(invoice.customer ?? null, invoice.recipient.name);
    this.seeTerm(invoice.paymentTerm);
    this.draft.set({
      ...draftOf(invoice, invoice.date),
      serviceDate: invoice.serviceDate,
      fiscalYear: invoice.fiscalYear ?? null,
    });
    void this.loadMailTo();
  }

  /** The page this navigation came from, as a return target (see `returnUrl`). */
  private origin() {
    const navigation = this.router.currentNavigation() ?? this.router.lastSuccessfulNavigation();
    const handed = navigation?.extras.state?.['returnUrl'];
    if (typeof handed === 'string') return handed;
    return returnTarget(this.router, navigation?.previousNavigation?.finalUrl);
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
      this.terms.set(await this.termApi.list());
    } catch {
      // The select then only shows the draft's own term.
    }
  }

  /** Remembers a term that may not be among `terms` (yet): the select and the preview still show it. */
  private seeTerm(term: PaymentTerm | null | undefined) {
    if (term) this.seenTerms.update((terms) => [...terms, term]);
  }

  /** The terms to choose from: the active ones, and the draft's own even if it was deactivated since. */
  termOptions(draft: InvoiceDraft): PaymentTerm[] {
    return termChoices(this.knownTerms(), draft.paymentTerm);
  }

  /** The payment terms as the PDF will show them: written on an issued invoice, else from the chosen term. */
  payment(draft: InvoiceDraft) {
    const invoice = this.invoice();
    if (invoice && this.readonly()) return issuedPayment(invoice);
    const term = this.knownTerms().find((t) => t.documentId === draft.paymentTerm);
    return paymentOf(term, draft.date, draft.items);
  }

  /** Links the draft to `customer` (null: to none), known under `name` (default: the customer's). */
  private link(customer: LinkedCustomer | null, name = customer?.name ?? '') {
    this.linked = customer ? { customer, name } : null;
    this.customer.set(customer);
  }

  /** Typing a name: the draft refers to its customer only under that customer's names; suggestions follow. */
  onNameInput(draft: InvoiceDraft, name: string) {
    draft.recipient.name = name;
    const linked = this.linked;
    const same =
      !!linked &&
      [linked.name, linked.customer.name].some((known) => customerKey(known) === customerKey(name));
    draft.customer = same ? linked.customer.documentId : null;
    this.customer.set(same ? linked.customer : null);
    clearTimeout(this.searchTimer);
    const search = ++this.searches;
    if (name.trim().length < 2) {
      this.suggestions.set([]);
      this.searchedName.set(name);
      return;
    }
    this.searchTimer = setTimeout(async () => {
      try {
        const found = await this.customerApi.search(name);
        if (search !== this.searches) return;
        this.suggestions.set(found);
        this.searchedName.set(name);
      } catch {
        // Suggestions only.
      }
    }, 200);
  }

  /** A name chosen from the suggestions (or typed exactly) picks that customer. */
  async onNameChange(draft: InvoiceDraft) {
    const name = draft.recipient.name;
    const search = this.searches;
    let known = this.suggestions().find(
      (customer) => customerKey(customer.name) === customerKey(name)
    );
    // Left the field before the suggestions arrived (or they missed it): ask for exactly that name.
    if (!known && !draft.customer && name.trim()) {
      try {
        known = (await this.customerApi.named(name)) ?? undefined;
      } catch {
        return;
      }
      // Typed on, or another invoice was loaded meanwhile.
      if (search !== this.searches || this.draft() !== draft) return;
    }
    if (known && known.documentId !== draft.customer) this.pickCustomer(draft, known);
  }

  /** Copies the customer's name, address and payment term into the draft. */
  pickCustomer(draft: InvoiceDraft, customer: Customer) {
    draft.customer = customer.documentId;
    draft.recipient = { name: customer.name, ...addressOf(customer.address) };
    if (customer.paymentTerm) {
      draft.paymentTerm = customer.paymentTerm.documentId;
      this.seeTerm(customer.paymentTerm);
    }
    this.link(customer);
  }

  /** A typed name that is no customer yet (Strapi creates it on save); only known once its search answered. */
  isNewCustomer(draft: InvoiceDraft) {
    const name = customerKey(draft.recipient.name);
    return (
      !!name &&
      !draft.customer &&
      customerKey(this.searchedName()) === name &&
      !this.suggestions().some((customer) => customerKey(customer.name) === name)
    );
  }

  /** The draft's address differs from the customer's (offer to save it there). */
  addressDiffers(draft: InvoiceDraft) {
    const customer = this.customer();
    if (!customer || this.readonly()) return false;
    const stored = addressOf(customer.address);
    return ADDRESS_LINES.some((key) => (draft.recipient[key] ?? '') !== (stored[key] ?? ''));
  }

  /** Saves the draft's address at the customer, keeping its other fields. */
  async saveAddressToCustomer(draft: InvoiceDraft) {
    const linked = this.customer();
    if (!linked) return;
    this.busy.set(true);
    try {
      const customer = await this.customerApi.get(linked.documentId);
      const saved = await this.customerApi.save(
        {
          name: customer.name,
          address: addressOf(draft.recipient),
          email: customer.email,
          notes: customer.notes,
          paymentTerm: customer.paymentTerm?.documentId ?? null,
        },
        customer.documentId
      );
      this.link(saved, this.linked?.name);
      this.toast.show(`Adresse bei ${saved.name} gespeichert`);
    } catch (error) {
      this.toast.showError('Speichern beim Kunden fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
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
      await this.router.navigate(['/', documentId], {
        replaceUrl: true,
        state: { returnUrl: this.returnUrl },
      });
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
        ? await this.invoiceApi.update(current.documentId, draft)
        : await this.invoiceApi.create(draft);
      this.invoice.set({ ...saved, recipient: draft.recipient, items: draft.items });
      // A new name is a customer now.
      if (saved.customer) {
        draft.customer = saved.customer.documentId;
        this.link(saved.customer, draft.recipient.name);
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
        return this.invoiceApi.pdf(documentId, issued);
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
      // Named like the stored file (given when issued, after the scheme of then).
      const { blob, name } = await this.invoiceApi.storedPdf(invoice.documentId);
      const url = URL.createObjectURL(blob);
      const link = this.document.createElement('a');
      link.href = url;
      link.download = name ?? `${safeFileName(invoice.number)}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      this.toast.showError('Download fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
  }

  private mailable(invoice: Invoice | null) {
    return (
      (invoice?.state === 'issued' || invoice?.state === 'paid') && invoice.source !== 'import'
    );
  }

  /** The info mail addresses, for „Info-Mail senden“; without them the button stays hidden. */
  private async loadMailTo() {
    if (!this.mailable(this.invoice())) return;
    try {
      const settings = await this.settingsApi.get();
      this.mailTo.set(settings.infoMailEnabled ? recipients(settings.infoMailTo) : []);
    } catch (error) {
      console.warn('Info-Mail: settings could not be read.', error);
    }
  }

  /** The info mail of an issued invoice again, to the settings' addresses (after asking: it can't be undone). */
  async sendInfoMail() {
    const invoice = this.invoice();
    if (!invoice || this.busy()) return;
    if (!confirm(`Info-Mail zu Rechnung ${invoice.number} an ${this.mailTo().join(', ')} senden?`))
      return;
    this.busy.set(true);
    try {
      this.showMail(await this.invoiceApi.sendInfoMail(invoice.documentId));
    } catch (error) {
      this.toast.showError('Info-Mail fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
  }

  /** A mail's result apart from the issue's toast: a failed mail never fails the issue. */
  private showMail(mail: MailResult) {
    if (mail.sent) this.toast.show('Info-Mail gesendet', 'info');
    else if (mail.pending) this.toast.show('Info-Mail wird im Hintergrund gesendet', 'info');
    else this.toast.showError('Info-Mail nicht gesendet', mailError(mail));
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
      const { invoice: issued, mail } = await this.invoiceApi.issue(documentId);
      this.invoice.set({ ...issued, recipient: draft.recipient, items: draft.items });
      this.toast.show(`Rechnung ${issued.number} ausgestellt`);
      // Null: the info mail is switched off.
      if (mail) this.showMail(mail);
      void this.loadMailTo();
    } catch (error) {
      this.toast.showError('Ausstellen fehlgeschlagen.', error);
      // The connection may have dropped after Strapi issued it (the answer waits for the info mail): shown as it is now.
      if (!created) await this.load(documentId, undefined, undefined);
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
      await this.invoiceApi.setState(invoice.documentId, state, paidAt);
      this.invoice.set({ ...invoice, state, paidAt });
      this.toast.show(`Rechnung ${invoice.number}: ${this.labels[state]}`);
    } catch (error) {
      this.toast.showError('Ändern fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
  }

  /**
   * Deletes the invoice: a draft (or one without a number) after a confirmation, an issued or imported one only with
   * its number typed in (one issued here then misses in the sequence). Asks by the invoice as it is now: one issued
   * elsewhere meanwhile is shown as such.
   */
  async remove() {
    const loaded = this.invoice();
    if (!loaded) return;
    this.busy.set(true);
    try {
      const invoice = await this.invoiceApi.get(loaded.documentId);
      if (invoice.state !== loaded.state) this.show(invoice);
      const confirmation = this.confirmDelete(invoice);
      if (!confirmation) return;
      await this.invoiceApi.remove(invoice.documentId, confirmation.number);
      this.toast.show(deletedMessage(invoice));
      await this.router.navigateByUrl(this.returnUrl, { replaceUrl: true });
    } catch (error) {
      this.toast.showError('Löschen fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
  }

  /** Asks before deleting `invoice`: null when cancelled, else the typed `number` Strapi needs (if it needs one). */
  private confirmDelete(invoice: Invoice): { number?: string } | null {
    if (invoice.state === 'draft') return confirm('Entwurf löschen?') ? {} : null;
    const imported = invoice.source === 'import';
    if (!invoice.number) {
      const question = imported
        ? 'Importierte Rechnung ohne Nummer samt ihrem Dokument endgültig löschen?'
        : 'Rechnung ohne Nummer endgültig löschen?';
      return confirm(question) ? {} : null;
    }
    const question = imported
      ? `Importierte Rechnung ${invoice.number} samt ihrem Dokument endgültig löschen?`
      : `Rechnung ${invoice.number} endgültig löschen?\n\nIhr PDF wird gelöscht und ihre Nummer fehlt danach in der Nummernfolge (sie wird nicht neu vergeben).`;
    const typed = prompt(
      `${question} Stornieren behält die Rechnung.\n\nZum Bestätigen die Rechnungsnummer eingeben:`
    );
    if (typed === null) return null;
    if (typed.trim() !== invoice.number) {
      this.toast.show('Die Nummer stimmt nicht, die Rechnung wurde nicht gelöscht.', 'error');
      return null;
    }
    return { number: typed.trim() };
  }

  /** Item amount for the table (unit price may be typed as "12,5"). */
  amount(item: InvoiceItem) {
    return formatMoney(itemCents({ ...item, unitPrice: toCents(item.unitPrice) / 100 }));
  }
}

/** The toast after deleting `invoice`. */
function deletedMessage(invoice: Invoice) {
  if (invoice.state === 'draft' && !invoice.number) return 'Entwurf gelöscht';
  return invoice.number ? `Rechnung ${invoice.number} gelöscht` : 'Rechnung gelöscht';
}

/** `url` when it is the invoice list (with its filter) or a customer's page, else the plain list. */
function returnTarget(router: Router, url: UrlTree | undefined) {
  const path = url && router.serializeUrl(url);
  return path && (/^\/(\?|$)/.test(path) || /^\/kunden\/(?!neu$)[^/?]+$/.test(path)) ? path : '/';
}
