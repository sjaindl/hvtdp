import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ImportInvoice, ImportMode, ImportResult, ImportServiceStatus } from './import.model';
import { Invoice } from './invoice.model';
import { invoiceData } from './invoice-api.service';
import { StrapiClientService } from './strapi-client.service';

/** The import of earlier invoices: reading a document, its PDF, creating the reviewed invoice. */
@Injectable({ providedIn: 'root' })
export class ImportApiService {
  private strapi = inject(StrapiClientService);
  private http = this.strapi.http;
  private url = `${this.strapi.base}/invoices/import`;

  /** Reads one document for the import (Strapi keeps its PDF for a day). */
  parse(file: File, mode: ImportMode = 'standard'): Promise<ImportResult> {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('mode', mode);
    return this.strapi.data(this.http.post<{ data: ImportResult }>(`${this.url}/parse`, form));
  }

  /** Whether the advanced import is switched on and its service answers. */
  serviceStatus(): Promise<ImportServiceStatus> {
    return this.strapi.data(this.http.get<{ data: ImportServiceStatus }>(`${this.url}/service`));
  }

  /** The PDF of a document read for the import (Word files as converted by Strapi). */
  pdf(hash: string): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.url}/${hash}`, { responseType: 'blob' }));
  }

  /** Creates the reviewed invoice; its stored PDF is the imported document. */
  create(hash: string, name: string, invoice: ImportInvoice): Promise<Invoice> {
    const data = {
      ...invoiceData(invoice),
      paymentTerms: invoice.paymentTerms,
      number: invoice.number.trim(),
      state: invoice.state,
      paidAt: invoice.state === 'paid' ? invoice.paidAt || invoice.date : null,
    };
    return this.strapi.data(this.http.post<{ data: Invoice }>(this.url, { hash, name, data }));
  }
}
