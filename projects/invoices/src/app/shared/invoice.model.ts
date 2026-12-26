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
