import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { CustomerApiService } from '../shared/customer-api.service';
import { Customer } from '../shared/customer.model';
import { formatMoney, invoiceSums } from '../shared/money';

/** `/kunden`: all customers by name with their number of invoices and the amount billed; search by name or place. */
@Component({
  selector: 'app-customer-list',
  templateUrl: './customer-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, EmptyStateComponent],
})
export class CustomerListComponent {
  private customerApi = inject(CustomerApiService);
  private toast = inject(ToastService);

  readonly customers = signal<Customer[] | null>(null);
  readonly failed = signal(false);
  readonly search = signal('');

  readonly shown = computed(() => {
    const search = this.search().trim().toLowerCase();
    const customers = this.customers() ?? [];
    if (!search) return customers;
    return customers.filter((customer) =>
      [customer.name, customer.address?.city, customer.address?.zip].some((value) =>
        value?.toLowerCase().includes(search)
      )
    );
  });

  constructor() {
    void this.load();
  }

  /** Issued and paid invoices per customer (drafts and cancelled ones don't count), by documentId. */
  private billedById = computed(() => {
    const billed = new Map<string, { count: number; amount: string }>();
    for (const customer of this.customers() ?? []) {
      const sums = invoiceSums(customer.invoices ?? []);
      billed.set(customer.documentId, { count: sums.count, amount: formatMoney(sums.billed) });
    }
    return billed;
  });

  billed(customer: Customer) {
    return this.billedById().get(customer.documentId);
  }

  async load() {
    this.failed.set(false);
    try {
      this.customers.set(await this.customerApi.list());
    } catch (error) {
      this.failed.set(true);
      this.toast.showError('Kunden konnten nicht geladen werden.', error);
    }
  }
}
