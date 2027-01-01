import { Address } from './customer.model';

/**
 * Customers are found by name: trimmed, inner spaces collapsed, case ignored — as Strapi links them
 * (`src/utils/invoice/customer.js` in hvtdp-strapi-invoices).
 */

/** Compares names: "  Muster   GmbH " → "muster gmbh". */
export const customerKey = (name: string | null | undefined) =>
  (name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

export const ADDRESS_LINES = ['addition', 'street', 'zip', 'city', 'country'] as const;

/** The address lines of a customer or recipient, empty ones as null. */
export const addressOf = (address: Address | null | undefined): Address =>
  Object.fromEntries(ADDRESS_LINES.map((key) => [key, address?.[key] || null]));
