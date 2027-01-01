import { Customer } from './customer.model';
import { InvoiceDraft, InvoiceState } from './invoice.model';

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
