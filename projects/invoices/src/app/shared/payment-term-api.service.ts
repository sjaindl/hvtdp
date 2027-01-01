import { Injectable, inject } from '@angular/core';

import { PaymentTerm } from './payment-term.model';
import { StrapiClientService } from './strapi-client.service';

/** A payment term as the payment terms page saves it. */
export type PaymentTermDraft = Omit<PaymentTerm, 'documentId'>;

/** The payment terms. */
@Injectable({ providedIn: 'root' })
export class PaymentTermApiService {
  private strapi = inject(StrapiClientService);

  /** All payment terms by name (inactive ones too: issued invoices and customers may still refer to them). */
  list(): Promise<PaymentTerm[]> {
    return this.strapi.pages<PaymentTerm>('payment-terms', { 'sort[0]': 'name:asc' });
  }

  /** Creates the payment term, or updates it with `documentId`. */
  save(draft: PaymentTermDraft, documentId?: string): Promise<PaymentTerm> {
    const optional = (value: number | string | null) =>
      value === null || value === '' ? null : Number(String(value).replace(',', '.'));
    const data = {
      name: draft.name.trim(),
      dueDays: Number(draft.dueDays),
      discountPercent: optional(draft.discountPercent),
      discountDays: optional(draft.discountDays),
      text: draft.text?.trim() || null,
      active: draft.active,
    };
    return this.strapi.save('payment-terms', data, documentId);
  }

  /** Refused by Strapi while an invoice, a customer or the settings use the term (deactivate it instead). */
  remove(documentId: string) {
    return this.strapi.remove('payment-terms', documentId);
  }
}
