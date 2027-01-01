import { ImportProvider } from './import.model';
import { PaymentTerm } from './payment-term.model';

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

/** The app's styles (see `shared/brand.ts`); null in the settings: `pink`. */
export type Brand = 'pink' | 'blau' | 'neutral';

/** The app's look: a style and its base colors as "#rrggbb" (null: the style's own). */
export interface BrandSettings {
  brand: Brand | null;
  brandPrimary: string | null;
  brandHeader: string | null;
  brandGlow: string | null;
}

/**
 * Single type `invoice-setting`: defaults for new invoices, the number scheme, the import vocabulary and service, and
 * the app's look.
 */
export interface InvoiceSettings extends BrandSettings {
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
}
