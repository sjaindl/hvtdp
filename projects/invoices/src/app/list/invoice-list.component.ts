import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { InvoiceApiService } from '../shared/invoice-api.service';
import { Invoice, STATE_LABELS, invoiceYear } from '../shared/invoice.model';
import { formatDate, formatMoney, toCents } from '../shared/money';

/** Invoices of one year (chips, newest first) with the sums of the year; drafts first. */
@Component({
  selector: 'app-invoice-list',
  templateUrl: './invoice-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, EmptyStateComponent],
})
export class InvoiceListComponent {
  private api = inject(InvoiceApiService);
  private toast = inject(ToastService);

  readonly invoices = signal<Invoice[] | null>(null);
  readonly failed = signal(false);
  private chosenYear = signal<string | null>(null);

  readonly years = computed(() =>
    [...new Set((this.invoices() ?? []).map((invoice) => String(invoiceYear(invoice))))]
      .sort()
      .reverse()
  );
  readonly year = computed(() => this.chosenYear() ?? this.years()[0] ?? null);

  readonly shown = computed(() => {
    const year = this.year();
    const invoices = (this.invoices() ?? []).filter(
      (invoice) => String(invoiceYear(invoice)) === year
    );
    return [
      ...invoices.filter((invoice) => invoice.state === 'draft'),
      ...invoices.filter((invoice) => invoice.state !== 'draft'),
    ];
  });

  /** Issued (open + paid) and still open amounts of the year; drafts and cancelled invoices don't count. */
  readonly sums = computed(() => {
    let issued = 0;
    let open = 0;
    for (const invoice of this.shown()) {
      const cents = toCents(invoice.total);
      if (invoice.state === 'issued' || invoice.state === 'paid') issued += cents;
      if (invoice.state === 'issued') open += cents;
    }
    return { issued: formatMoney(issued), open: formatMoney(open), openCents: open };
  });

  readonly labels = STATE_LABELS;
  readonly formatDate = formatDate;
  readonly money = (total: number | null) => formatMoney(toCents(total));

  constructor() {
    void this.load();
  }

  selectYear(year: string) {
    this.chosenYear.set(year);
  }

  async load() {
    this.failed.set(false);
    try {
      this.invoices.set(await this.api.list());
    } catch (error) {
      this.failed.set(true);
      this.toast.showError('Rechnungen konnten nicht geladen werden.', error);
    }
  }
}
