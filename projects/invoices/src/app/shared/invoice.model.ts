import { Address, Customer } from './customer.model';
import { PaymentTerm } from './payment-term.model';

/** An invoice of the invoices Strapi (`api::invoice.invoice`, repo hvtdp-strapi-invoices). */
export type InvoiceState = 'draft' | 'issued' | 'paid' | 'cancelled';

/** Name and address on an invoice: a copy of the customer's as billed, kept when the customer changes. */
export interface Recipient extends Address {
  name: string;
}

export interface InvoiceItem {
  description: string;
  quantity: number;
  unit?: string | null;
  unitPrice: number;
}

/**
 * What the editor changes; number, state, total, dates of issue and the payment fields are set by Strapi. Without
 * `customer`, Strapi links the customer of the recipient's name (created if there is none).
 */
export interface InvoiceDraft {
  /** "2026-12-26" */
  date: string;
  serviceDate: string | null;
  /**
   * Booked to the previous year (e.g. written in January for the year before): the number carries that year and the
   * list counts the invoice to it. null: the year of `date`.
   */
  fiscalYear?: number | null;
  subject: string;
  salutation: string;
  intro: string;
  /** documentId of the customer. */
  customer: string | null;
  /** documentId of the payment term. */
  paymentTerm: string | null;
  recipient: Recipient;
  items: InvoiceItem[];
}

export interface Invoice extends Omit<InvoiceDraft, 'customer' | 'paymentTerm'> {
  documentId: string;
  customer?: Pick<Customer, 'documentId' | 'name' | 'address'> | null;
  paymentTerm?: PaymentTerm | null;
  /** Payment terms as written on the invoice when it was issued (or imported). */
  paymentTerms: string | null;
  dueDate?: string | null;
  discountPercent?: number | string | null;
  discountUntil?: string | null;
  /** "2026110601" (invoice date + counter of the day), null while a draft. */
  number: string | null;
  state: InvoiceState;
  total: number | null;
  issuedAt: string | null;
  paidAt: string | null;
  /** `import`: an earlier invoice brought in with its original document (see the import page). */
  source?: 'app' | 'import' | null;
  /** File name of the imported document. */
  sourceName?: string | null;
}

/** The year an invoice counts to in the list: its fiscal year, else the year of its date. */
export function invoiceYear(invoice: Pick<InvoiceDraft, 'date' | 'fiscalYear'>) {
  return invoice.fiscalYear ?? Number(invoice.date.slice(0, 4));
}

/** The year chip that shows every year (list and reports). */
export const ALL_YEARS = 'alle';

/** The years of `invoices` (by `invoiceYear`), newest first. */
export const yearsOf = (invoices: Pick<InvoiceDraft, 'date' | 'fiscalYear'>[]) =>
  [...new Set(invoices.map((invoice) => String(invoiceYear(invoice))))].sort().reverse();

/** The fiscal year to save: only the year before the date's differs from the default (null). */
export function fiscalYearOf(invoice: Pick<InvoiceDraft, 'date' | 'fiscalYear'>) {
  const year = Number(invoice.date.slice(0, 4));
  return invoice.fiscalYear === year - 1 ? invoice.fiscalYear : null;
}

export const STATE_LABELS: Record<InvoiceState, string> = {
  draft: 'Entwurf',
  issued: 'Offen',
  paid: 'Bezahlt',
  cancelled: 'Storniert',
};
