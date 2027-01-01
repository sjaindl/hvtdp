import { Invoice, InvoiceItem } from './invoice.model';

/**
 * Amounts in cents, as Strapi computes them (`src/utils/invoice/totals.js` in hvtdp-strapi-invoices), so the editor's
 * total is the one on the PDF.
 */
export const toCents = (value: number | string | null | undefined) => {
  const number = typeof value === 'string' ? Number(value.replace(',', '.')) : Number(value);
  return Number.isFinite(number) ? Math.round(number * 100) : 0;
};

export const itemCents = (item: InvoiceItem) => {
  const quantity = Number(item.quantity);
  return Math.round((Number.isFinite(quantity) ? quantity : 0) * toCents(item.unitPrice));
};

export const totalCents = (items: InvoiceItem[]) =>
  items.reduce((sum, item) => sum + itemCents(item), 0);

const euros = new Intl.NumberFormat('de-AT', { maximumFractionDigits: 0 });

/** Cents → "€ 500.-" for whole euros, else "€ 12,50", as on the club's invoices. */
export function formatMoney(cents: number) {
  const sign = cents < 0 ? '-' : '';
  const whole = euros.format(Math.floor(Math.abs(cents) / 100)).replace(/\u00a0/g, '.');
  const rest = Math.abs(cents) % 100;
  return `€ ${sign}${whole}${rest ? `,${String(rest).padStart(2, '0')}` : '.-'}`;
}

/** "2026-12-26" → "26.12.2026" */
export function formatDate(value: string | null | undefined) {
  if (!value) return '';
  const [year, month, day] = value.slice(0, 10).split('-');
  return `${day}.${month}.${year}`;
}

/** Today as "2026-12-26" in local time. */
export function today(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Billed (issued and paid), paid and still open (issued) cents; drafts and cancelled invoices don't count. */
export interface Sums {
  count: number;
  billed: number;
  paid: number;
  open: number;
}

export const emptySums = (): Sums => ({ count: 0, billed: 0, paid: 0, open: 0 });

/** Adds `invoice` to `sums` if it counts (issued or paid). */
export function addToSums(sums: Sums, invoice: Pick<Invoice, 'state' | 'total'>) {
  if (invoice.state !== 'issued' && invoice.state !== 'paid') return;
  const cents = toCents(invoice.total);
  sums.count++;
  sums.billed += cents;
  if (invoice.state === 'paid') sums.paid += cents;
  else sums.open += cents;
}

export function invoiceSums(invoices: Pick<Invoice, 'state' | 'total'>[]) {
  const sums = emptySums();
  for (const invoice of invoices) addToSums(sums, invoice);
  return sums;
}
