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
import { CustomerApiService, CustomerDraft } from '../shared/customer-api.service';
import { PaymentTermApiService } from '../shared/payment-term-api.service';
import { Customer } from '../shared/customer.model';
import { Invoice, STATE_LABELS } from '../shared/invoice.model';
import { PaymentTerm } from '../shared/payment-term.model';
import { formatDate, formatMoney, invoiceSums, toCents } from '../shared/money';
import { termChoices } from '../shared/payment';

const draftOf = (customer: Customer | null): CustomerDraft => ({
  name: customer?.name ?? '',
  address: { ...customer?.address },
  email: customer?.email ?? null,
  notes: customer?.notes ?? null,
  paymentTerm: customer?.paymentTerm?.documentId ?? null,
});

/**
 * `/kunden/neu` and `/kunden/:documentId`: a customer's name, address, email, notes and default payment term
 * (plain draft object with ngModel), below it their invoices. Changes don't touch issued invoices: they keep the
 * address they were billed to. A customer with invoices can't be deleted.
 */
@Component({
  selector: 'app-customer-editor',
  templateUrl: './customer-editor.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink],
})
export class CustomerEditorComponent {
  private invoiceApi = inject(InvoiceApiService);
  private customerApi = inject(CustomerApiService);
  private termApi = inject(PaymentTermApiService);
  private router = inject(Router);
  private toast = inject(ToastService);

  /** Route parameter; missing on `/kunden/neu`. */
  readonly documentId = input<string>();

  readonly customer = signal<Customer | null>(null);
  readonly draft = signal<CustomerDraft | null>(null);
  readonly invoices = signal<Invoice[]>([]);
  readonly terms = signal<PaymentTerm[]>([]);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  private loads = 0;

  readonly title = computed(() => this.customer()?.name ?? 'Neuer Kunde');
  /** Issued and paid invoices; still open ones. */
  readonly sums = computed(() => {
    const { billed, open } = invoiceSums(this.invoices());
    return { billed: formatMoney(billed), open: formatMoney(open), openCents: open };
  });

  readonly labels = STATE_LABELS;
  readonly formatDate = formatDate;
  readonly money = (total: number | null) => formatMoney(toCents(total));

  constructor() {
    // Reused between URLs of the same route: load again.
    effect(() => {
      const documentId = this.documentId();
      untracked(() => void this.load(documentId));
    });
  }

  private async load(documentId: string | undefined) {
    const load = ++this.loads;
    this.customer.set(null);
    this.draft.set(null);
    this.invoices.set([]);
    this.error.set(null);
    try {
      const [customer, invoices, terms] = await Promise.all([
        documentId ? this.customerApi.get(documentId) : null,
        documentId ? this.invoiceApi.list(documentId) : [],
        this.termApi.list(),
      ]);
      if (load !== this.loads) return;
      this.customer.set(customer);
      this.invoices.set(invoices);
      this.terms.set(terms);
      this.draft.set(draftOf(customer));
    } catch (error) {
      if (load !== this.loads) return;
      this.error.set('Der Kunde konnte nicht geladen werden.');
      this.toast.showError('Der Kunde konnte nicht geladen werden.', error);
    }
  }

  /** The active terms, and the customer's own even if it was deactivated since. */
  termOptions(draft: CustomerDraft) {
    return termChoices(this.terms(), draft.paymentTerm);
  }

  async save() {
    const draft = this.draft();
    if (!draft) return;
    if (!draft.name.trim()) {
      this.toast.show('Bitte den Namen eintragen.', 'error');
      return;
    }
    const current = this.customer();
    this.busy.set(true);
    try {
      const saved = await this.customerApi.save(draft, current?.documentId);
      this.toast.show('Gespeichert');
      if (current) {
        this.customer.set(saved);
      } else {
        // `/kunden/neu` → `/kunden/:documentId` is another route: the new component loads the customer.
        await this.router.navigate(['/kunden', saved.documentId], { replaceUrl: true });
      }
    } catch (error) {
      this.toast.showError('Speichern fehlgeschlagen (gibt es den Namen schon?).', error);
    } finally {
      this.busy.set(false);
    }
  }

  async remove() {
    const customer = this.customer();
    if (!customer || this.invoices().length || !confirm(`Kunde ${customer.name} löschen?`)) return;
    this.busy.set(true);
    try {
      await this.customerApi.remove(customer.documentId);
      this.toast.show('Kunde gelöscht');
      await this.router.navigate(['/kunden']);
    } catch (error) {
      this.toast.showError('Löschen fehlgeschlagen.', error);
    } finally {
      this.busy.set(false);
    }
  }
}
