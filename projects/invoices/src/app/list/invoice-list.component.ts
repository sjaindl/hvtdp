import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { InvoiceApiService } from '../shared/invoice-api.service';
import { Invoice, STATE_LABELS, invoiceYear } from '../shared/invoice.model';
import { formatDate, formatMoney, invoiceSums, toCents, today } from '../shared/money';
import { isOverdue } from '../shared/payment';

/** The chip that shows the invoices of every year. */
export const ALL_YEARS = 'alle';

/**
 * Invoices of one year (chips, newest first; „Alle“ for every year) with the sums of the year; drafts first. `?kunde=<documentId>` shows
 * only that customer's invoices (the customer select, links from the customer page).
 */
@Component({
  selector: 'app-invoice-list',
  templateUrl: './invoice-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, EmptyStateComponent],
})
export class InvoiceListComponent {
  private invoiceApi = inject(InvoiceApiService);
  private toast = inject(ToastService);
  private router = inject(Router);

  /** Query parameter: documentId of the customer whose invoices are shown. */
  readonly kunde = input<string>();

  readonly invoices = signal<Invoice[] | null>(null);
  readonly failed = signal(false);
  private chosenYear = signal<string | null>(null);

  /**
   * The customers that have invoices, by name (the filter's options); the chosen one even without invoices (e.g. a
   * stale link), so the filter stays visible and can be reset.
   */
  readonly customers = computed(() => {
    const byId = new Map<string, string>();
    for (const invoice of this.invoices() ?? []) {
      if (invoice.customer) byId.set(invoice.customer.documentId, invoice.customer.name);
    }
    const chosen = this.kunde();
    if (chosen && this.invoices() && !byId.has(chosen)) byId.set(chosen, 'Kunde ohne Rechnungen');
    return [...byId]
      .map(([documentId, name]) => ({ documentId, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  });

  /** The invoices of the chosen customer, or all. */
  private filtered = computed(() => {
    const customer = this.kunde();
    const invoices = this.invoices() ?? [];
    return customer
      ? invoices.filter((invoice) => invoice.customer?.documentId === customer)
      : invoices;
  });

  readonly years = computed(() =>
    [...new Set(this.filtered().map((invoice) => String(invoiceYear(invoice))))].sort().reverse()
  );
  readonly year = computed(() => this.chosenYear() ?? this.years()[0] ?? null);
  readonly allYears = ALL_YEARS;

  readonly shown = computed(() => {
    const year = this.year();
    const invoices =
      year === ALL_YEARS
        ? this.filtered()
        : this.filtered().filter((invoice) => String(invoiceYear(invoice)) === year);
    return [
      ...invoices.filter((invoice) => invoice.state === 'draft'),
      ...invoices.filter((invoice) => invoice.state !== 'draft'),
    ];
  });

  /** Issued (open + paid) and still open amounts of the year (or of all years); drafts and cancelled invoices don't count. */
  readonly sums = computed(() => {
    const { billed, open } = invoiceSums(this.shown());
    return { issued: formatMoney(billed), open: formatMoney(open), openCents: open };
  });

  readonly labels = STATE_LABELS;
  readonly formatDate = formatDate;
  readonly money = (total: number | null) => formatMoney(toCents(total));
  private today = today();
  readonly overdue = (invoice: Invoice) => isOverdue(invoice, this.today);

  constructor() {
    void this.load();
  }

  selectYear(year: string) {
    this.chosenYear.set(year);
  }

  selectCustomer(customer: string | null) {
    this.chosenYear.set(null);
    void this.router.navigate([], { queryParams: { kunde: customer || null }, replaceUrl: true });
  }

  async load() {
    this.failed.set(false);
    try {
      this.invoices.set(await this.invoiceApi.list());
    } catch (error) {
      this.failed.set(true);
      this.toast.showError('Rechnungen konnten nicht geladen werden.', error);
    }
  }
}
