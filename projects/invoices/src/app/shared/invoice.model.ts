/** An invoice of the invoices Strapi (`api::invoice.invoice`, repo hvtdp-strapi-invoices). */
export type InvoiceState = 'draft' | 'issued' | 'paid' | 'cancelled';

export interface Recipient {
  name: string;
  addition?: string | null;
  street?: string | null;
  zip?: string | null;
  city?: string | null;
  country?: string | null;
  email?: string | null;
}

export interface InvoiceItem {
  description: string;
  quantity: number;
  unit?: string | null;
  unitPrice: number;
}

/** What the editor changes; number, state, total and dates of issue are set by Strapi. */
export interface InvoiceDraft {
  /** "2026-12-26" */
  date: string;
  serviceDate: string | null;
  subject: string;
  salutation: string;
  intro: string;
  paymentTerms: string;
  recipient: Recipient;
  items: InvoiceItem[];
}

export interface Invoice extends InvoiceDraft {
  documentId: string;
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
  /** The number printed on the document, when it was taken and `number` is a suggestion. */
  printedNumber?: string;
  state: ImportState;
  paidAt: string | null;
}

/** Answer of `POST /api/invoices/import/parse` for one uploaded file. */
export interface ImportResult {
  /** SHA-256 of the upload; the import refers to the kept PDF by it. */
  hash: string;
  name: string;
  /** null when the document has no readable text. */
  invoice: Omit<ImportInvoice, 'state' | 'paidAt'> | null;
  /** The total printed on the document. */
  total: number | null;
  /** Keep the file from being imported until they are fixed in the review. */
  errors: string[];
  warnings: string[];
  /** An invoice imported from the same file earlier. */
  duplicate: { documentId: string; number: string } | null;
}

/** Defaults for new invoices (single type `invoice-setting`). */
export interface InvoiceSettings {
  subject: string | null;
  salutation: string | null;
  intro: string | null;
  paymentTerms: string | null;
}

export const STATE_LABELS: Record<InvoiceState, string> = {
  draft: 'Entwurf',
  issued: 'Offen',
  paid: 'Bezahlt',
  cancelled: 'Storniert',
};
