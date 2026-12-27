import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '@hvtdp/environment';
import {
  ImportInvoice,
  ImportResult,
  Invoice,
  InvoiceDraft,
  InvoiceSettings,
  InvoiceState,
  Recipient,
  fiscalYearOf,
} from './invoice.model';

const PAGE_SIZE = 100;

/** HTTP calls to the invoices Strapi (see the README of hvtdp-strapi-invoices for the endpoints). */
@Injectable({ providedIn: 'root' })
export class InvoiceApiService {
  private http = inject(HttpClient);
  private base = `${environment.invoicesCmsUrl}/api`;

  /** The earlier recipients, cached until an invoice is written. */
  private recipientsCache: Promise<Recipient[]> | null = null;

  /** All invoices with their recipient, newest first (page by page). */
  list(): Promise<Invoice[]> {
    return this.pages();
  }

  /** Earlier recipients by name, latest first (for the editor's suggestions; only the recipients are loaded). */
  recipients(): Promise<Recipient[]> {
    this.recipientsCache ??= this.pages({ 'fields[0]': 'date' }).then(
      (invoices) => {
        const byName = new Map<string, Recipient>();
        for (const invoice of invoices) {
          const name = invoice.recipient?.name?.trim();
          if (name && !byName.has(name)) byName.set(name, invoice.recipient);
        }
        return [...byName.values()];
      },
      (error) => {
        this.recipientsCache = null;
        throw error;
      }
    );
    return this.recipientsCache;
  }

  private async pages(params: Record<string, string> = {}): Promise<Invoice[]> {
    const invoices: Invoice[] = [];
    for (let page = 1; ; page++) {
      const response = await firstValueFrom(
        this.http.get<{ data: Invoice[]; meta: { pagination: { pageCount: number } } }>(
          `${this.base}/invoices`,
          {
            params: {
              ...params,
              'populate[recipient]': 'true',
              'sort[0]': 'date:desc',
              'sort[1]': 'number:desc',
              'pagination[page]': page,
              'pagination[pageSize]': PAGE_SIZE,
            },
          }
        )
      );
      invoices.push(...response.data);
      if (page >= response.meta.pagination.pageCount) return invoices;
    }
  }

  async get(documentId: string): Promise<Invoice> {
    const response = await firstValueFrom(
      this.http.get<{ data: Invoice }>(`${this.base}/invoices/${documentId}`, {
        params: { 'populate[recipient]': 'true', 'populate[items]': 'true' },
      })
    );
    return response.data;
  }

  async settings(): Promise<InvoiceSettings> {
    const response = await firstValueFrom(
      this.http.get<{ data: InvoiceSettings }>(`${this.base}/invoice-setting`)
    );
    return response.data;
  }

  async create(draft: InvoiceDraft): Promise<Invoice> {
    const response = await firstValueFrom(
      this.http.post<{ data: Invoice }>(`${this.base}/invoices`, { data: toData(draft) })
    );
    this.recipientsCache = null;
    return response.data;
  }

  async update(documentId: string, draft: InvoiceDraft): Promise<Invoice> {
    const response = await firstValueFrom(
      this.http.put<{ data: Invoice }>(`${this.base}/invoices/${documentId}`, {
        data: toData(draft),
      })
    );
    this.recipientsCache = null;
    return response.data;
  }

  async remove(documentId: string) {
    await firstValueFrom(this.http.delete(`${this.base}/invoices/${documentId}`));
    this.recipientsCache = null;
  }

  /** Assigns the number, stores the PDF; the invoice can't be changed afterwards. */
  async issue(documentId: string): Promise<Invoice> {
    const response = await firstValueFrom(
      this.http.post<{ data: Invoice }>(`${this.base}/invoices/${documentId}/issue`, {})
    );
    return response.data;
  }

  /** Paid, cancelled or open again (the only changes of an issued invoice). */
  async setState(documentId: string, state: InvoiceState, paidAt: string | null) {
    await firstValueFrom(
      this.http.put(`${this.base}/invoices/${documentId}`, { data: { state, paidAt } })
    );
  }

  /** Reads one document for the import (Strapi keeps its PDF for a day). */
  async parseImport(file: File): Promise<ImportResult> {
    const form = new FormData();
    form.append('file', file, file.name);
    const response = await firstValueFrom(
      this.http.post<{ data: ImportResult }>(`${this.base}/invoices/import/parse`, form)
    );
    return response.data;
  }

  /** The PDF of a document read for the import (Word files as converted by Strapi). */
  importPdf(hash: string): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${this.base}/invoices/import/${hash}`, { responseType: 'blob' })
    );
  }

  /** Creates the reviewed invoice; its stored PDF is the imported document. */
  async importInvoice(hash: string, name: string, invoice: ImportInvoice): Promise<Invoice> {
    const data = {
      ...toData(invoice),
      number: invoice.number.trim(),
      state: invoice.state,
      paidAt: invoice.state === 'paid' ? invoice.paidAt || invoice.date : null,
    };
    const response = await firstValueFrom(
      this.http.post<{ data: Invoice }>(`${this.base}/invoices/import`, { hash, name, data })
    );
    this.recipientsCache = null;
    return response.data;
  }

  /** The PDF: rendered on the fly for a draft (`preview`), the stored one of an issued invoice. */
  pdf(documentId: string, issued: boolean): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${this.base}/invoices/${documentId}/${issued ? 'pdf' : 'preview'}`, {
        responseType: 'blob',
      })
    );
  }
}

/** Only the fields the editor owns; the items without their component ids (Strapi replaces the list). */
function toData(draft: InvoiceDraft) {
  return {
    date: draft.date,
    serviceDate: draft.serviceDate || null,
    fiscalYear: fiscalYearOf(draft),
    subject: draft.subject,
    salutation: draft.salutation,
    intro: draft.intro,
    paymentTerms: draft.paymentTerms,
    recipient: {
      name: draft.recipient.name,
      addition: draft.recipient.addition || null,
      street: draft.recipient.street || null,
      zip: draft.recipient.zip || null,
      city: draft.recipient.city || null,
      country: draft.recipient.country || null,
      email: draft.recipient.email || null,
    },
    items: draft.items.map((item) => ({
      description: item.description,
      quantity: Number(item.quantity),
      unit: item.unit || null,
      unitPrice: Number(item.unitPrice),
    })),
  };
}
