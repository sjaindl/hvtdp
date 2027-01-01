import { Invoice, InvoiceItem } from './invoice.model';
import { Payment, PaymentTerm } from './payment-term.model';
import { formatDate, formatMoney, toCents, totalCents } from './money';

/**
 * Payment terms for the editor's preview, as Strapi computes them when issuing (`src/utils/invoice/payment.js` in
 * hvtdp-strapi-invoices), so the preview is what the PDF says.
 */

const percentFormat = new Intl.NumberFormat('de-AT', { maximumFractionDigits: 3 });

/** "2026-12-26" + 14 → "2027-01-09" */
export function addDays(date: string, days: number) {
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

const toNumber = (value: number | string | null | undefined) => toCents(value) / 100;
const days = (value: number | string | null | undefined) =>
  Math.max(0, Math.round(toNumber(value)));
const discountCentsOf = (cents: number, percent: number) => Math.round((cents * percent) / 100);

/** "2 %", "2,5 %" */
export const formatPercent = (percent: number | string | null | undefined) =>
  `${percentFormat.format(toNumber(percent))} %`;

/** A term in short: "30 Tage", "30 Tage, 14 Tage 2 % Skonto". */
export function termSummary(term: PaymentTerm) {
  const due = term.dueDays ? `${term.dueDays} Tage` : 'sofort';
  return term.discountPercent && term.discountDays != null
    ? `${due}, ${term.discountDays} Tage ${formatPercent(term.discountPercent)} Skonto`
    : due;
}

/** The terms to offer: the active ones, and `chosen` even if it was deactivated since. */
export const termChoices = (terms: PaymentTerm[], chosen: string | null) =>
  terms.filter((term) => term.active || term.documentId === chosen);

/** What `term` means for an invoice of `date` with `items`; null without term or date. */
export function paymentOf(
  term: PaymentTerm | null | undefined,
  date: string | null | undefined,
  items: InvoiceItem[]
): Payment | null {
  if (!term || !date) return null;
  const cents = totalCents(items);
  const dueDays = days(term.dueDays);
  const percent = toNumber(term.discountPercent);
  const withDiscount = percent > 0 && term.discountDays != null;
  const dueDate = addDays(date, dueDays);
  const discountUntil = withDiscount ? addDays(date, days(term.discountDays)) : null;
  const discountCents = withDiscount ? discountCentsOf(cents, percent) : 0;
  const net = dueDays === 0 ? 'sofort ohne Abzug' : `bis ${formatDate(dueDate)} ohne Abzug`;
  const generated = withDiscount
    ? `Zahlbar bis ${formatDate(discountUntil)} mit ${formatPercent(percent)} Skonto (${formatMoney(discountCents)}) oder ${net}.`
    : `Zahlbar ${net}.`;
  return {
    text: term.text?.trim() || generated,
    dueDate,
    discountPercent: withDiscount ? percent : null,
    discountUntil,
    discountCents,
    payableCents: cents - discountCents,
  };
}

/** What was written on an issued (or imported) invoice. */
export function issuedPayment(
  invoice: Pick<Invoice, 'paymentTerms' | 'dueDate' | 'discountPercent' | 'discountUntil' | 'items'>
): Payment {
  const cents = totalCents(invoice.items);
  const percent = invoice.discountUntil ? toNumber(invoice.discountPercent) : 0;
  const discountCents = percent ? discountCentsOf(cents, percent) : 0;
  return {
    text: invoice.paymentTerms ?? '',
    dueDate: invoice.dueDate ?? null,
    discountPercent: percent || null,
    discountUntil: percent ? (invoice.discountUntil ?? null) : null,
    discountCents,
    payableCents: cents - discountCents,
  };
}

/** Issued, not paid, and past its due date. */
export const isOverdue = (invoice: Pick<Invoice, 'state' | 'dueDate'>, todayIso: string): boolean =>
  invoice.state === 'issued' && !!invoice.dueDate && invoice.dueDate < todayIso;
