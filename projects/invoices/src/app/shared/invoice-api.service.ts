import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '@hvtdp/environment';
import {
  Address,
  Customer,
  ImportInvoice,
  ImportMode,
  ImportResult,
  ImportServiceStatus,
  Invoice,
  InvoiceDraft,
  InvoiceSettings,
  InvoiceState,
  InvoiceTemplate,
  MailResult,
  TemplatePage,
  PaymentTerm,
  Vocabulary,
  fiscalYearOf,
} from './invoice.model';
import { addressOf, customerKey } from './customer';

const PAGE_SIZE = 100;
/** Suggestions while typing a customer's name. */
const SEARCH_SIZE = 8;
const INVOICE_POPULATE = {
  'populate[recipient]': 'true',
  'populate[items]': 'true',
  'populate[customer][populate][address]': 'true',
  'populate[paymentTerm]': 'true',
};
const CUSTOMER_POPULATE = { 'populate[address]': 'true', 'populate[paymentTerm]': 'true' };

type Params = Record<string, string | number>;

/** A customer as the customer editor saves it; `paymentTerm` is a documentId. */
export interface CustomerDraft {
  name: string;
  address: Address;
  email: string | null;
  notes: string | null;
  paymentTerm: string | null;
}

/** The settings as the settings page saves them; `paymentTerm` is a documentId. */
/** `importServiceKey`: a new key, empty keeps the stored one, null removes it. */
export type SettingsDraft = Omit<InvoiceSettings, 'paymentTerm'> & {
  paymentTerm: string | null;
  importServiceKey: string | null;
};

/** An HTML template as the designer saves it. */
export interface TemplateDraft {
  name: string;
  html: string;
  footerHtml: string;
  page: TemplatePage;
}

/** A payment term as the payment terms page saves it. */
export type PaymentTermDraft = Omit<PaymentTerm, 'documentId'>;

/** HTTP calls to the invoices Strapi (see the README of hvtdp-strapi-invoices for the endpoints). */
@Injectable({ providedIn: 'root' })
export class InvoiceApiService {
  private http = inject(HttpClient);
  private base = `${environment.invoicesCmsUrl}/api`;

  /** All invoices with their recipient, newest first; only one customer's with `customer` (documentId). */
  list(customer?: string): Promise<Invoice[]> {
    return this.pages<Invoice>('invoices', {
      'populate[recipient]': 'true',
      'populate[customer][fields][0]': 'name',
      'sort[0]': 'date:desc',
      'sort[1]': 'number:desc',
      ...(customer ? { 'filters[customer][documentId][$eq]': customer } : {}),
    });
  }

  /** Every entry of a collection, page by page. */
  private async pages<T>(collection: string, params: Params): Promise<T[]> {
    const entries: T[] = [];
    for (let page = 1; ; page++) {
      const response = await firstValueFrom(
        this.http.get<{ data: T[]; meta: { pagination: { pageCount: number } } }>(
          `${this.base}/${collection}`,
          { params: { ...params, 'pagination[page]': page, 'pagination[pageSize]': PAGE_SIZE } }
        )
      );
      entries.push(...response.data);
      if (page >= response.meta.pagination.pageCount) return entries;
    }
  }

  async get(documentId: string): Promise<Invoice> {
    const response = await firstValueFrom(
      this.http.get<{ data: Invoice }>(`${this.base}/invoices/${documentId}`, {
        params: INVOICE_POPULATE,
      })
    );
    return response.data;
  }

  async settings(): Promise<InvoiceSettings> {
    const response = await firstValueFrom(
      this.http.get<{ data: InvoiceSettings }>(`${this.base}/invoice-setting`, {
        params: { 'populate[paymentTerm]': 'true' },
      })
    );
    return response.data;
  }

  /** Strapi refuses a number scheme that can't number invoices and a vocabulary without the required words. */
  async saveSettings(draft: SettingsDraft): Promise<InvoiceSettings> {
    const words = (list: string[]) => list.map((word) => word.trim()).filter(Boolean);
    const vocabulary = Object.fromEntries(
      Object.entries(draft.vocabulary).map(([key, list]) => [
        key,
        key === 'itemHeader' ? (list as string[][]).map(words) : words(list as string[]),
      ])
    ) as unknown as Vocabulary;
    const data = {
      subject: draft.subject?.trim() || null,
      salutation: draft.salutation?.trim() || null,
      intro: draft.intro?.trim() || null,
      paymentTerm: draft.paymentTerm || null,
      numberPattern: draft.numberPattern.trim(),
      numberReset: draft.numberReset,
      fileNamePattern: draft.fileNamePattern?.trim() || null,
      vocabulary,
      importServiceEnabled: draft.importServiceEnabled,
      importServiceUrl: draft.importServiceUrl?.trim() || null,
      importServiceProvider: draft.importServiceProvider || null,
      // Left out (undefined) keeps the stored key.
      importServiceKey:
        draft.importServiceKey === null ? null : draft.importServiceKey.trim() || undefined,
      infoMailEnabled: draft.infoMailEnabled,
      infoMailTo: draft.infoMailTo?.trim() || null,
      infoMailSubject: draft.infoMailSubject?.trim() || null,
      infoMailText: draft.infoMailText?.trim() || null,
    };
    const response = await firstValueFrom(
      this.http.put<{ data: InvoiceSettings }>(
        `${this.base}/invoice-setting`,
        { data },
        { params: { 'populate[paymentTerm]': 'true' } }
      )
    );
    return response.data;
  }

  async create(draft: InvoiceDraft): Promise<Invoice> {
    const response = await firstValueFrom(
      this.http.post<{ data: Invoice }>(
        `${this.base}/invoices`,
        { data: toData(draft) },
        { params: INVOICE_POPULATE }
      )
    );
    return response.data;
  }

  async update(documentId: string, draft: InvoiceDraft): Promise<Invoice> {
    const response = await firstValueFrom(
      this.http.put<{ data: Invoice }>(
        `${this.base}/invoices/${documentId}`,
        { data: toData(draft) },
        { params: INVOICE_POPULATE }
      )
    );
    return response.data;
  }

  /** Any invoice; one issued here needs its number as `confirm` (Strapi refuses otherwise). */
  async remove(documentId: string, confirm?: string) {
    await firstValueFrom(
      this.http.delete(`${this.base}/invoices/${documentId}/remove`, {
        params: confirm ? { confirm } : {},
      })
    );
  }

  /**
   * Assigns the number, stores the PDF; the invoice can't be changed afterwards. `mail`: the info mail's result,
   * null while it is switched off.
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
  async sendInfoMail(documentId: string): Promise<MailResult> {
    const response = await firstValueFrom(
      this.http.post<{ data: MailResult }>(`${this.base}/invoices/${documentId}/info-mail`, {})
    );
    return response.data;
  }

  /** A test mail to these addresses (comma separated). */
  async testMail(to: string): Promise<MailResult> {
    const response = await firstValueFrom(
      this.http.post<{ data: MailResult }>(`${this.base}/invoice-setting/mail-test`, { to })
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
  async parseImport(file: File, mode: ImportMode = 'standard'): Promise<ImportResult> {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('mode', mode);
    const response = await firstValueFrom(
      this.http.post<{ data: ImportResult }>(`${this.base}/invoices/import/parse`, form)
    );
    return response.data;
  }

  /** Whether the advanced import is switched on and its service answers. */
  async importServiceStatus(): Promise<ImportServiceStatus> {
    const response = await firstValueFrom(
      this.http.get<{ data: ImportServiceStatus }>(`${this.base}/invoices/import/service`)
    );
    return response.data;
  }

  /**
   * Tests the settings page's service config before it is saved. No key (empty field): Strapi uses the stored one,
   * but only for the stored address; a removed key (null) is tested as none.
   */
  async checkImportService(draft: SettingsDraft): Promise<ImportServiceStatus> {
    const response = await firstValueFrom(
      this.http.post<{ data: ImportServiceStatus }>(`${this.base}/invoice-setting/service-check`, {
        url: draft.importServiceUrl?.trim() || null,
        key: draft.importServiceKey === null ? null : draft.importServiceKey?.trim() || undefined,
        provider: draft.importServiceProvider || null,
      })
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
      paymentTerms: invoice.paymentTerms,
      number: invoice.number.trim(),
      state: invoice.state,
      paidAt: invoice.state === 'paid' ? invoice.paidAt || invoice.date : null,
    };
    const response = await firstValueFrom(
      this.http.post<{ data: Invoice }>(`${this.base}/invoices/import`, { hash, name, data })
    );
    return response.data;
  }

  /**
   * Customers whose name contains `search` (for the editor's suggestions), by name; the customer of exactly that
   * name first, even when more than a page of others contain it.
   */
  async searchCustomers(search: string): Promise<Customer[]> {
    const [exact, containing] = await Promise.all([
      this.customerNamed(search),
      this.findCustomers({
        'filters[name][$containsi]': search.trim(),
        'sort[0]': 'name:asc',
        'pagination[pageSize]': SEARCH_SIZE,
      }),
    ]);
    if (!exact) return containing;
    return [exact, ...containing.filter((customer) => customer.documentId !== exact.documentId)];
  }

  /** The customer of that name as Strapi links it (spaces and case ignored), or null. */
  async customerNamed(name: string): Promise<Customer | null> {
    const wanted = customerKey(name);
    if (!wanted) return null;
    // All names, compared here like Strapi does: SQLite's $eqi folds only ASCII letters ("MÜLLER" ≠ "Müller").
    const customers = await this.pages<Customer>('customers', CUSTOMER_POPULATE);
    return customers.find((customer) => customerKey(customer.name) === wanted) ?? null;
  }

  private async findCustomers(params: Params): Promise<Customer[]> {
    const response = await firstValueFrom(
      this.http.get<{ data: Customer[] }>(`${this.base}/customers`, {
        params: { ...CUSTOMER_POPULATE, ...params },
      })
    );
    return response.data;
  }

  /** All customers by name, with the state and total of their invoices. */
  customers(): Promise<Customer[]> {
    return this.pages<Customer>('customers', {
      'populate[address]': 'true',
      'populate[invoices][fields][0]': 'state',
      'populate[invoices][fields][1]': 'total',
      'sort[0]': 'name:asc',
    });
  }

  async customer(documentId: string): Promise<Customer> {
    const response = await firstValueFrom(
      this.http.get<{ data: Customer }>(`${this.base}/customers/${documentId}`, {
        params: CUSTOMER_POPULATE,
      })
    );
    return response.data;
  }

  /** Creates the customer, or updates it with `documentId`. */
  async saveCustomer(draft: CustomerDraft, documentId?: string): Promise<Customer> {
    const data = {
      name: draft.name.trim(),
      address: addressOf(draft.address),
      email: draft.email?.trim() || null,
      notes: draft.notes?.trim() || null,
      paymentTerm: draft.paymentTerm || null,
    };
    const url = `${this.base}/customers${documentId ? `/${documentId}` : ''}`;
    const options = { params: CUSTOMER_POPULATE };
    const response = await firstValueFrom(
      documentId
        ? this.http.put<{ data: Customer }>(url, { data }, options)
        : this.http.post<{ data: Customer }>(url, { data }, options)
    );
    return response.data;
  }

  /** Refused by Strapi while the customer has invoices. */
  async removeCustomer(documentId: string) {
    await firstValueFrom(this.http.delete(`${this.base}/customers/${documentId}`));
  }

  /** All payment terms by name (inactive ones too: issued invoices and customers may still refer to them). */
  paymentTerms(): Promise<PaymentTerm[]> {
    return this.pages<PaymentTerm>('payment-terms', { 'sort[0]': 'name:asc' });
  }

  /** Creates the payment term, or updates it with `documentId`. */
  async savePaymentTerm(draft: PaymentTermDraft, documentId?: string): Promise<PaymentTerm> {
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
    const url = `${this.base}/payment-terms${documentId ? `/${documentId}` : ''}`;
    const response = await firstValueFrom(
      documentId
        ? this.http.put<{ data: PaymentTerm }>(url, { data })
        : this.http.post<{ data: PaymentTerm }>(url, { data })
    );
    return response.data;
  }

  /** Refused by Strapi while an invoice, a customer or the settings use the term (deactivate it instead). */
  async removePaymentTerm(documentId: string) {
    await firstValueFrom(this.http.delete(`${this.base}/payment-terms/${documentId}`));
  }

  /** All templates (without their content), the active one first, then by name. */
  templates(): Promise<InvoiceTemplate[]> {
    // Without html/footerHtml: inline images make them large.
    return this.pages<InvoiceTemplate>('invoice-templates', {
      'fields[0]': 'name',
      'fields[1]': 'kind',
      'fields[2]': 'active',
      'fields[3]': 'updatedAt',
      'populate[file][fields][0]': 'name',
      'populate[file][fields][1]': 'url',
      'sort[0]': 'active:desc',
      'sort[1]': 'name:asc',
    });
  }

  async template(documentId: string): Promise<InvoiceTemplate> {
    const response = await firstValueFrom(
      this.http.get<{ data: InvoiceTemplate }>(`${this.base}/invoice-templates/${documentId}`, {
        params: { 'populate[file][fields][0]': 'name' },
      })
    );
    return response.data;
  }

  /** Creates an HTML template, or updates it with `documentId` (Strapi cleans the markup). */
  async saveTemplate(draft: TemplateDraft, documentId?: string): Promise<InvoiceTemplate> {
    const data = {
      name: draft.name.trim(),
      kind: 'html',
      html: draft.html,
      footerHtml: draft.footerHtml,
      page: draft.page,
    };
    const url = `${this.base}/invoice-templates${documentId ? `/${documentId}` : ''}`;
    const response = await firstValueFrom(
      documentId
        ? this.http.put<{ data: InvoiceTemplate }>(url, { data })
        : this.http.post<{ data: InvoiceTemplate }>(url, { data })
    );
    return response.data;
  }

  /** Makes the template the active one; Strapi switches the others off. */
  async activateTemplate(documentId: string) {
    await firstValueFrom(
      this.http.put(`${this.base}/invoice-templates/${documentId}`, { data: { active: true } })
    );
  }

  /** Refused by Strapi for the active template and one invoices were issued with. */
  async removeTemplate(documentId: string) {
    await firstValueFrom(this.http.delete(`${this.base}/invoice-templates/${documentId}`));
  }

  /** A Word template (.docx), inactive until activated. */
  async uploadTemplate(file: File, name: string): Promise<InvoiceTemplate> {
    const form = new FormData();
    form.append('file', file);
    form.append('name', name);
    const response = await firstValueFrom(
      this.http.post<{ data: InvoiceTemplate }>(`${this.base}/invoice-templates/upload`, form)
    );
    return response.data;
  }

  /** A template's content for the designer (a Word template converted to HTML). */
  async convertTemplate(
    documentId: string
  ): Promise<{ html: string; footerHtml: string | null; page: TemplatePage | null }> {
    const response = await firstValueFrom(
      this.http.post<{
        data: { html: string; footerHtml: string | null; page: TemplatePage | null };
      }>(`${this.base}/invoice-templates/${documentId}/convert`, {})
    );
    return response.data;
  }

  /** The designer's unsaved state as PDF, filled with the newest invoice (or a sample). */
  previewTemplate(draft: Omit<TemplateDraft, 'name'>): Promise<Blob> {
    return firstValueFrom(
      this.http.post(`${this.base}/invoice-templates/preview`, draft, { responseType: 'blob' })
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
function toData(draft: InvoiceDraft) {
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
