import { Injectable, inject } from '@angular/core';

import { Address, Customer } from './customer.model';
import { addressOf, customerKey } from './customer';
import { Params, StrapiClientService } from './strapi-client.service';

/** Suggestions while typing a customer's name. */
const SEARCH_SIZE = 8;
const CUSTOMER_POPULATE = { 'populate[address]': 'true', 'populate[paymentTerm]': 'true' };

/** A customer as the customer editor saves it; `paymentTerm` is a documentId. */
export interface CustomerDraft {
  name: string;
  address: Address;
  email: string | null;
  notes: string | null;
  paymentTerm: string | null;
}

/** The customers: list, search by name, editing. */
@Injectable({ providedIn: 'root' })
export class CustomerApiService {
  private strapi = inject(StrapiClientService);

  /** All customers by name, with the state and total of their invoices. */
  list(): Promise<Customer[]> {
    return this.strapi.pages<Customer>('customers', {
      'populate[address]': 'true',
      'populate[invoices][fields][0]': 'state',
      'populate[invoices][fields][1]': 'total',
      'sort[0]': 'name:asc',
    });
  }

  get(documentId: string): Promise<Customer> {
    return this.strapi.data(
      this.strapi.http.get<{ data: Customer }>(`${this.strapi.base}/customers/${documentId}`, {
        params: CUSTOMER_POPULATE,
      })
    );
  }

  /**
   * Customers whose name contains `search` (for the editor's suggestions), by name; the customer of exactly that
   * name first, even when more than a page of others contain it.
   */
  async search(search: string): Promise<Customer[]> {
    const [exact, containing] = await Promise.all([
      this.named(search),
      this.find({
        'filters[name][$containsi]': search.trim(),
        'sort[0]': 'name:asc',
        'pagination[pageSize]': SEARCH_SIZE,
      }),
    ]);
    if (!exact) return containing;
    return [exact, ...containing.filter((customer) => customer.documentId !== exact.documentId)];
  }

  /** The customer of that name as Strapi links it (spaces and case ignored), or null. */
  async named(name: string): Promise<Customer | null> {
    const wanted = customerKey(name);
    if (!wanted) return null;
    // All names, compared here like Strapi does: SQLite's $eqi folds only ASCII letters ("MÜLLER" ≠ "Müller").
    const customers = await this.strapi.pages<Customer>('customers', CUSTOMER_POPULATE);
    return customers.find((customer) => customerKey(customer.name) === wanted) ?? null;
  }

  private find(params: Params): Promise<Customer[]> {
    return this.strapi.data(
      this.strapi.http.get<{ data: Customer[] }>(`${this.strapi.base}/customers`, {
        params: { ...CUSTOMER_POPULATE, ...params },
      })
    );
  }

  /** Creates the customer, or updates it with `documentId`. */
  save(draft: CustomerDraft, documentId?: string): Promise<Customer> {
    const data = {
      name: draft.name.trim(),
      address: addressOf(draft.address),
      email: draft.email?.trim() || null,
      notes: draft.notes?.trim() || null,
      paymentTerm: draft.paymentTerm || null,
    };
    return this.strapi.save('customers', data, documentId, CUSTOMER_POPULATE);
  }

  /** Refused by Strapi while the customer has invoices. */
  remove(documentId: string) {
    return this.strapi.remove('customers', documentId);
  }
}
