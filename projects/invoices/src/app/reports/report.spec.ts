import { ALL_YEARS, Invoice, yearsOf } from '../shared/invoice.model';
import {
  ReportFilter,
  byCustomer,
  filterInvoices,
  kpis,
  monthOf,
  niceMax,
  periods,
  toCsv,
} from './report';

const invoice = (fields: Partial<Invoice>): Invoice =>
  ({
    documentId: fields.number ?? 'x',
    date: '2026-03-15',
    fiscalYear: null,
    state: 'paid',
    total: 100,
    source: 'app',
    customer: { documentId: 'c1', name: 'Muster GmbH' },
    recipient: { name: 'Muster GmbH' },
    ...fields,
  }) as Invoice;

const invoices = [
  invoice({ number: '1', date: '2026-03-15', total: 100, state: 'paid' }),
  invoice({ number: '2', date: '2026-03-20', total: 50.5, state: 'issued', dueDate: '2026-04-01' }),
  invoice({ number: '3', date: '2026-07-01', total: 200, state: 'cancelled' }),
  invoice({ number: null, date: '2026-07-02', total: 80, state: 'draft' }),
  invoice({
    number: '5',
    date: '2025-11-30',
    total: 300,
    customer: { documentId: 'c2', name: 'Andere KG' } as Invoice['customer'],
    source: 'import',
  }),
  // Booked to 2025: counts in December 2025.
  invoice({
    number: '6',
    date: '2026-01-10',
    fiscalYear: 2025,
    total: 20,
    customer: null,
    recipient: { name: 'Ohne Kunde' } as Invoice['recipient'],
  }),
];
const all: ReportFilter = {
  year: ALL_YEARS,
  month: null,
  customer: null,
  state: null,
  source: null,
};

describe('report', () => {
  it('counts a booking to the previous year in its December', () => {
    expect(monthOf(invoices[5])).toBe(12);
    expect(monthOf(invoices[0])).toBe(3);
    expect(yearsOf(invoices)).toEqual(['2026', '2025']);
  });

  it('filters by year, month, customer, state and source', () => {
    const numbers = (filter: Partial<ReportFilter>) =>
      filterInvoices(invoices, { ...all, ...filter }).map((i) => i.number);
    expect(numbers({ year: '2026' })).toEqual(['1', '2', '3', null]);
    expect(numbers({ year: '2026', month: 3 })).toEqual(['1', '2']);
    expect(numbers({ year: '2025', month: 12 })).toEqual(['6']);
    // A month only counts within a year.
    expect(numbers({ month: 3 })).toHaveLength(6);
    expect(numbers({ customer: 'c2' })).toEqual(['5']);
    expect(numbers({ state: 'issued' })).toEqual(['2']);
    expect(numbers({ source: 'import' })).toEqual(['5']);
  });

  it('sums issued and paid invoices per month, per year and per customer', () => {
    const months = periods(filterInvoices(invoices, { ...all, year: '2026' }), '2026');
    expect(months).toHaveLength(12);
    expect(months[2]).toMatchObject({
      label: 'Mär',
      short: 'M',
      count: 2,
      billed: 15050,
      paid: 10000,
      open: 5050,
    });
    // Cancelled and drafts don't count, but the month still has invoices to open.
    expect(months[6]).toMatchObject({ count: 0, invoices: 2 });
    expect(months[7].invoices).toBe(0);

    const years = periods(invoices, ALL_YEARS);
    expect(years.map((p) => [p.key, p.billed])).toEqual([
      ['2025', 32000],
      ['2026', 15050],
    ]);

    expect(byCustomer(invoices).map((c) => [c.name, c.billed, c.customer])).toEqual([
      ['Andere KG', 30000, 'c2'],
      ['Muster GmbH', 15050, 'c1'],
      ['Ohne Kunde', 2000, null],
    ]);
  });

  it('fills the years between, computes tiles and a round axis', () => {
    const gap = periods(
      [invoice({ date: '2022-01-01' }), invoice({ date: '2024-01-01' })],
      ALL_YEARS
    );
    expect(gap.map((p) => p.short)).toEqual(['’22', '’23', '’24']);

    const tiles = kpis(invoices, '2026-12-28');
    expect(tiles).toMatchObject({
      count: 4,
      billed: 47050,
      paid: 42000,
      open: 5050,
      overdue: 5050,
      overdueCount: 1,
      average: 11763,
      drafts: 1,
      cancelled: 1,
    });

    expect(niceMax(0)).toBe(10000);
    expect(niceMax(321000)).toBe(500000);
    expect(niceMax(150000)).toBe(200000);
    expect(niceMax(240000)).toBe(250000);
  });

  it('exports CSV for a spreadsheet', () => {
    const csv = toCsv([
      invoice({
        number: '7',
        recipient: { name: 'A; "B"' } as Invoice['recipient'],
        total: 1234.5,
      }),
    ]);
    const [header, row] = csv.split('\r\n');
    expect(header).toBe(
      'Nummer;Datum;Buchungsjahr;Empfänger;Kunde;Status;Betrag;Fällig;Bezahlt am;Quelle'
    );
    expect(row).toBe('7;15.03.2026;2026;"A; ""B""";Muster GmbH;Bezahlt;1234,50;;;App');
    // A name that Excel would read as a formula stays text.
    const formula = toCsv([
      invoice({ recipient: { name: '=HYPERLINK("x")' } as Invoice['recipient'] }),
    ]);
    expect(formula.split('\r\n')[1]).toContain(`"'=HYPERLINK(""x"")"`);
    // A negative amount stays a number.
    expect(toCsv([invoice({ total: -12.5 })]).split('\r\n')[1]).toContain(';-12,50;');
    expect(
      toCsv([invoice({ recipient: { name: '-5 Rabatt' } as Invoice['recipient'] })])
    ).toContain(";'-5 Rabatt;");
  });
});
