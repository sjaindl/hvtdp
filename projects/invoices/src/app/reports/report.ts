import { Invoice, InvoiceState, STATE_LABELS, invoiceYear } from '../shared/invoice.model';
import { formatDate, toCents } from '../shared/money';
import { isOverdue } from '../shared/payment';

/** The chip that shows every year. */
export const ALL_YEARS = 'alle';
export const MONTHS = [
  'Jän',
  'Feb',
  'Mär',
  'Apr',
  'Mai',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Okt',
  'Nov',
  'Dez',
];

export interface ReportFilter {
  /** A year ("2026") or `ALL_YEARS`. */
  year: string;
  /** 1–12, only within a year. */
  month: number | null;
  /** Customer documentId. */
  customer: string | null;
  state: InvoiceState | null;
  source: 'app' | 'import' | null;
}

/** Sums in cents; like the list, only issued and paid invoices count (drafts and cancelled ones don't). */
export interface Sums {
  count: number;
  billed: number;
  paid: number;
  open: number;
}

export interface Period extends Sums {
  /** "2026" in the years view, "3" (March) within a year. */
  key: string;
  label: string;
  /** For narrow axes: "J", "F", … or "’26". */
  short: string;
}

export interface CustomerSums extends Sums {
  /** Customer documentId, else the recipient's name (invoices without customer). */
  key: string;
  name: string;
  customer: string | null;
}

export interface Kpis extends Sums {
  overdue: number;
  overdueCount: number;
  average: number;
  drafts: number;
  cancelled: number;
}

const counts = (invoice: Invoice) => invoice.state === 'issued' || invoice.state === 'paid';

function add(sums: Sums, invoice: Invoice) {
  if (!counts(invoice)) return;
  const cents = toCents(invoice.total);
  sums.count++;
  sums.billed += cents;
  if (invoice.state === 'paid') sums.paid += cents;
  else sums.open += cents;
}

const empty = (): Sums => ({ count: 0, billed: 0, paid: 0, open: 0 });

/**
 * The month an invoice counts to within its year: its date's, but December for one booked to the previous year
 * (its date lies in January of the next).
 */
export function monthOf(invoice: Pick<Invoice, 'date' | 'fiscalYear'>) {
  const year = Number(invoice.date.slice(0, 4));
  return invoice.fiscalYear != null && invoice.fiscalYear < year
    ? 12
    : Number(invoice.date.slice(5, 7));
}

/** The years with invoices, newest first. */
export const yearsOf = (invoices: Invoice[]) =>
  [...new Set(invoices.map((invoice) => String(invoiceYear(invoice))))].sort().reverse();

/** The invoices the filter lets through. */
export function filterInvoices(invoices: Invoice[], filter: ReportFilter) {
  return invoices.filter(
    (invoice) =>
      (filter.year === ALL_YEARS || String(invoiceYear(invoice)) === filter.year) &&
      (filter.year === ALL_YEARS || !filter.month || monthOf(invoice) === filter.month) &&
      (!filter.customer || invoice.customer?.documentId === filter.customer) &&
      (!filter.state || invoice.state === filter.state) &&
      (!filter.source || (invoice.source ?? 'app') === filter.source)
  );
}

/** Per month of `year` (all twelve), or per year for `ALL_YEARS` (oldest first, gaps filled). */
export function periods(invoices: Invoice[], year: string): Period[] {
  if (year !== ALL_YEARS) {
    const months = MONTHS.map((label, i) => ({
      key: String(i + 1),
      label,
      short: label[0],
      ...empty(),
    }));
    for (const invoice of invoices) add(months[monthOf(invoice) - 1], invoice);
    return months;
  }
  const years = invoices.map(invoiceYear);
  if (!years.length) return [];
  const result: Period[] = [];
  for (let y = Math.min(...years); y <= Math.max(...years); y++)
    result.push({ key: String(y), label: String(y), short: `’${String(y).slice(2)}`, ...empty() });
  const first = Number(result[0].key);
  for (const invoice of invoices) add(result[invoiceYear(invoice) - first], invoice);
  return result;
}

/** Per customer (else per recipient name), the most billed first. */
export function byCustomer(invoices: Invoice[]): CustomerSums[] {
  const groups = new Map<string, CustomerSums>();
  for (const invoice of invoices) {
    if (!counts(invoice)) continue;
    const name = invoice.customer?.name ?? invoice.recipient?.name ?? '–';
    const key = invoice.customer?.documentId ?? `name:${name}`;
    const group = groups.get(key) ?? {
      key,
      name,
      customer: invoice.customer?.documentId ?? null,
      ...empty(),
    };
    add(group, invoice);
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) => b.billed - a.billed || a.name.localeCompare(b.name, 'de')
  );
}

export function kpis(invoices: Invoice[], today: string): Kpis {
  const sums = empty();
  let overdue = 0;
  let overdueCount = 0;
  for (const invoice of invoices) {
    add(sums, invoice);
    if (isOverdue(invoice, today)) {
      overdue += toCents(invoice.total);
      overdueCount++;
    }
  }
  return {
    ...sums,
    overdue,
    overdueCount,
    average: sums.count ? Math.round(sums.billed / sums.count) : 0,
    drafts: invoices.filter((invoice) => invoice.state === 'draft').length,
    cancelled: invoices.filter((invoice) => invoice.state === 'cancelled').length,
  };
}

/** A round axis maximum (cents) above `value` (1, 2, 2.5, 5 × 10ⁿ), at least € 100. */
export function niceMax(value: number) {
  // Nothing billed: an axis up to € 100 rather than to a cent.
  if (value <= 10_000) return 10_000;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * power >= value) ?? 10;
  return step * power;
}

const csvField = (value: string | number | null | undefined) => {
  let text = value == null ? '' : String(value);
  // A name like "=SUMME(…)" (e.g. from an imported document) must stay text in Excel.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The invoices as CSV for a spreadsheet (semicolons, decimal comma, as Excel reads it in Austria). */
export function toCsv(invoices: Invoice[]) {
  const header = [
    'Nummer',
    'Datum',
    'Buchungsjahr',
    'Empfänger',
    'Kunde',
    'Status',
    'Betrag',
    'Fällig',
    'Bezahlt am',
    'Quelle',
  ];
  const rows = invoices.map((invoice) => [
    invoice.number ?? '',
    formatDate(invoice.date),
    invoiceYear(invoice),
    invoice.recipient?.name ?? '',
    invoice.customer?.name ?? '',
    STATE_LABELS[invoice.state],
    (toCents(invoice.total) / 100).toFixed(2).replace('.', ','),
    invoice.dueDate ? formatDate(invoice.dueDate) : '',
    invoice.paidAt ? formatDate(invoice.paidAt) : '',
    invoice.source === 'import' ? 'Import' : 'App',
  ]);
  return [header, ...rows].map((row) => row.map(csvField).join(';')).join('\r\n');
}
