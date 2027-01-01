import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { Invoice, InvoiceDraft, InvoiceState, fiscalYearOf } from './invoice.model';
import { addressOf } from './customer';
import { MailResult } from './settings.model';
import { StrapiClientService } from './strapi-client.service';

const INVOICE_POPULATE = {
  'populate[recipient]': 'true',
  'populate[items]': 'true',
  'populate[customer][populate][address]': 'true',
  'populate[paymentTerm]': 'true',
};

/** The invoices: list, drafts, issuing, state and PDFs. */
@Injectable({ providedIn: 'root' })
export class InvoiceApiService {
  private strapi = inject(StrapiClientService);
  private http = this.strapi.http;
  private base = this.strapi.base;

  /** All invoices with their recipient, newest first; only one customer's with `customer` (documentId). */
  list(customer?: string): Promise<Invoice[]> {
    return this.strapi.pages<Invoice>('invoices', {
      'populate[recipient]': 'true',
      'populate[customer][fields][0]': 'name',
      'sort[0]': 'date:desc',
      'sort[1]': 'number:desc',
      ...(customer ? { 'filters[customer][documentId][$eq]': customer } : {}),
    });
  }

  get(documentId: string): Promise<Invoice> {
    return this.strapi.data(
      this.http.get<{ data: Invoice }>(`${this.base}/invoices/${documentId}`, {
        params: INVOICE_POPULATE,
      })
    );
  }

  create(draft: InvoiceDraft): Promise<Invoice> {
    return this.strapi.save('invoices', invoiceData(draft), undefined, INVOICE_POPULATE);
  }

  update(documentId: string, draft: InvoiceDraft): Promise<Invoice> {
    return this.strapi.save('invoices', invoiceData(draft), documentId, INVOICE_POPULATE);
  }

  /** Any invoice; an issued or imported one needs its number as `confirm` (Strapi refuses otherwise). */
  remove(documentId: string, confirm?: string) {
    return this.strapi.remove('invoices', documentId, 'remove', confirm ? { confirm } : {});
  }

  /**
   * Assigns the number, stores the PDF; the invoice can't be changed afterwards. `mail`: the info mail's result,
   * null while it is switched off. Strapi waits for the mail server up to 8 s (its `MAIL_WAIT`) before it answers, so
   * no timeout here: a shorter one would report an invoice that was issued as failed.
   */
  async issue(documentId: string): Promise<{ invoice: Invoice; mail: MailResult | null }> {
    const response = await firstValueFrom(
      this.http.post<{ data: Invoice; meta?: { mail?: MailResult | null } }>(
        `${this.base}/invoices/${documentId}/issue`,
        {}
      )
    );
    return { invoice: response.data, mail: response.meta?.mail ?? null };
  }

  /** The info mail of an issued invoice (again). */
  sendInfoMail(documentId: string): Promise<MailResult> {
    return this.strapi.data(
      this.http.post<{ data: MailResult }>(`${this.base}/invoices/${documentId}/info-mail`, {})
    );
  }

  /** Paid, cancelled or open again (the only changes of an issued invoice). */
  async setState(documentId: string, state: InvoiceState, paidAt: string | null) {
    await firstValueFrom(
      this.http.put(`${this.base}/invoices/${documentId}`, { data: { state, paidAt } })
    );
  }

  /** The PDF: rendered on the fly for a draft (`preview`), the stored one of an issued invoice. */
  pdf(documentId: string, issued: boolean): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${this.base}/invoices/${documentId}/${issued ? 'pdf' : 'preview'}`, {
        responseType: 'blob',
      })
    );
  }

  /** The stored PDF of an issued invoice with its file name (Content-Disposition), null if it has none. */
  async storedPdf(documentId: string): Promise<{ blob: Blob; name: string | null }> {
    const response = await firstValueFrom(
      this.http.get(`${this.base}/invoices/${documentId}/pdf`, {
        responseType: 'blob',
        observe: 'response',
      })
    );
    const disposition = response.headers.get('Content-Disposition') ?? '';
    return { blob: response.body!, name: /filename="([^"]+)"/.exec(disposition)?.[1] ?? null };
  }
}

/** Only the fields the editor owns; the items without their component ids (Strapi replaces the list). */
export function invoiceData(draft: InvoiceDraft) {
  return {
    date: draft.date,
    serviceDate: draft.serviceDate || null,
    fiscalYear: fiscalYearOf(draft),
    subject: draft.subject,
    salutation: draft.salutation,
    intro: draft.intro,
    customer: draft.customer || null,
    paymentTerm: draft.paymentTerm || null,
    recipient: { name: draft.recipient.name, ...addressOf(draft.recipient) },
    items: draft.items.map((item) => ({
      description: item.description,
      quantity: Number(item.quantity),
      unit: item.unit || null,
      unitPrice: Number(item.unitPrice),
    })),
  };
}
