/** An invoice of the invoices Strapi (`api::invoice.invoice`, repo hvtdp-strapi-invoices). */
export type InvoiceState = 'draft' | 'issued' | 'paid' | 'cancelled';

/** Address lines (a customer's; the name is the customer's own field). */
export interface Address {
  addition?: string | null;
  street?: string | null;
  zip?: string | null;
  city?: string | null;
  country?: string | null;
}

/** Name and address on an invoice: a copy of the customer's as billed, kept when the customer changes. */
export interface Recipient extends Address {
  name: string;
}

/**
 * Due in `dueDays` days, optionally `discountPercent` Skonto within `discountDays` (`api::payment-term.payment-term`).
 * The PDF shows `text`, or a text generated from the days (`shared/payment.ts`).
 */
export interface PaymentTerm {
  documentId: string;
  name: string;
  dueDays: number;
  discountPercent: number | string | null;
  discountDays: number | null;
  text: string | null;
  /** Inactive terms aren't offered for new invoices any more. */
  active: boolean;
}

/** What a payment term means for one invoice (amounts in cents). */
export interface Payment {
  text: string;
  dueDate: string | null;
  discountPercent: number | null;
  discountUntil: string | null;
  discountCents: number;
  payableCents: number;
}

/** A recipient of invoices (`api::customer.customer`). */
export interface Customer {
  documentId: string;
  name: string;
  address: Address | null;
  email: string | null;
  notes: string | null;
  /** The customer's default payment term (populated). */
  paymentTerm?: PaymentTerm | null;
  /** Their invoices, when populated (only the fields the customer pages need). */
  invoices?: Pick<Invoice, 'documentId' | 'state' | 'total'>[];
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

/** An imported invoice is issued, paid or cancelled right away. */
export type ImportState = Exclude<InvoiceState, 'draft'>;

/** What the import read from a document and the review page edits. */
export interface ImportInvoice extends InvoiceDraft {
  number: string;
  /** The printed payment terms (an imported invoice keeps them as text). */
  paymentTerms: string;
  /** The number printed on the document, when it was taken and `number` is a suggestion. */
  printedNumber?: string;
  state: ImportState;
  paidAt: string | null;
}

/** How a file is read: Strapi's parser, or the import service of the settings (OCR + LLM). */
export type ImportMode = 'standard' | 'advanced';

/** LLM providers of the import service; null in the settings: the service's default. */
export type ImportProvider = 'anthropic' | 'openai' | 'ollama';

/** What read a file in the advanced mode. */
export interface ImportService {
  /** `ocr`: a scan, read by OCR. */
  source: 'text' | 'ocr';
  /** 0–100 */
  ocrConfidence: number | null;
  provider: string | null;
  model: string | null;
}

/** Whether the import service answers (`GET /api/invoices/import/service`, `POST /api/invoice-setting/service-check`). */
export interface ImportServiceStatus {
  /** Switched on in the settings (only the import page's status). */
  enabled?: boolean;
  available: boolean;
  /** Why it isn't available. */
  message: string | null;
  ocr?: boolean;
  /** What reads with the chosen provider. */
  model?: string | null;
}

/** Answer of `POST /api/invoices/import/parse` for one uploaded file. */
export interface ImportResult {
  /** SHA-256 of the upload; the import refers to the kept PDF by it. */
  hash: string;
  name: string;
  mode: ImportMode;
  /** Set in the advanced mode. */
  service: ImportService | null;
  /** null when the document has no readable text. */
  invoice: Omit<ImportInvoice, 'state' | 'paidAt' | 'customer' | 'paymentTerm'> | null;
  /** The total printed on the document. */
  total: number | null;
  /** Keep the file from being imported until they are fixed in the review. */
  errors: string[];
  warnings: string[];
  /** An invoice imported from the same file earlier. */
  duplicate: { documentId: string; number: string } | null;
  /** The existing customer of the recipient's name; null: the import creates it. */
  customer: Pick<Customer, 'documentId' | 'name'> | null;
}

/** When the invoice counter starts again (see `shared/numbering.ts`). */
export type NumberReset = 'daily' | 'monthly' | 'yearly' | 'never';

/** The words the import looks for (Strapi `src/utils/invoice/vocabulary.js`); `itemHeader`: description and quantity columns. */
export interface Vocabulary {
  number: string[];
  date: string[];
  serviceDate: string[];
  subject: string[];
  paymentTerms: string[];
  total: string[];
  itemHeader: [string[], string[]];
  afterItems: string[];
  salutation: string[];
  recipientPrefix: string[];
  recipientAddition: string[];
  currency: string[];
}

/** Single type `invoice-setting`: defaults for new invoices, the number scheme, the import vocabulary and service. */
export interface InvoiceSettings {
  subject: string | null;
  salutation: string | null;
  intro: string | null;
  /** Default payment term for new invoices (populated). */
  paymentTerm: PaymentTerm | null;
  numberPattern: string;
  numberReset: NumberReset;
  /** The stored PDF's name; empty: the number. */
  fileNamePattern: string | null;
  vocabulary: Vocabulary;
  /** The advanced import (steff-fleet's invoice-parser); its key is never sent, only whether one is stored. */
  importServiceEnabled: boolean;
  importServiceUrl: string | null;
  importServiceProvider: ImportProvider | null;
  importServiceKeySet: boolean;
  /** The info mail to the club when an invoice is issued (Strapi mail.js); `mailConfigured`: the server has SMTP. */
  infoMailEnabled: boolean;
  infoMailTo: string | null;
  infoMailSubject: string | null;
  infoMailText: string | null;
  mailConfigured: boolean;
}

/** What became of an info mail: sent, or why not (no SMTP on the server: only logged). */
export interface MailResult {
  sent: boolean;
  error: string | null;
}

export type TemplateKind = 'docx' | 'html';
export type TemplateFont = 'sans' | 'serif' | 'narrow';

/** Page setup of an HTML template: margins and footer height in mm, font size in pt (Strapi html-template.js). */
export interface TemplatePage {
  top: number;
  right: number;
  bottom: number;
  left: number;
  footer: number;
  font: TemplateFont;
  size: number;
}

/** An invoice template: a Word file (`docx`) or the designer's HTML (`html`); one is active. */
export interface InvoiceTemplate {
  documentId: string;
  name: string;
  kind: TemplateKind;
  html: string | null;
  footerHtml: string | null;
  page: TemplatePage | null;
  active: boolean;
  file: { name: string; url: string } | null;
  updatedAt: string;
}

/** The year an invoice counts to in the list: its fiscal year, else the year of its date. */
export function invoiceYear(invoice: Pick<InvoiceDraft, 'date' | 'fiscalYear'>) {
  return invoice.fiscalYear ?? Number(invoice.date.slice(0, 4));
}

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
