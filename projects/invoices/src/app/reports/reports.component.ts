import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { InvoiceApiService } from '../shared/invoice-api.service';
import { Invoice, InvoiceState, STATE_LABELS } from '../shared/invoice.model';
import { formatDate, formatMoney, toCents, today } from '../shared/money';
import {
  ALL_YEARS,
  MONTHS,
  ReportFilter,
  byCustomer,
  filterInvoices,
  kpis,
  niceMax,
  periods,
  toCsv,
  yearsOf,
} from './report';

/** Customers in the bar chart; the table lists all. */
const TOP_CUSTOMERS = 8;
/** Makes Excel read the CSV as UTF-8 (Umlaute). */
const BOM = String.fromCharCode(0xfeff);
const STATES: InvoiceState[] = ['issued', 'paid', 'cancelled', 'draft'];

/**
 * `/auswertung`: statistics of the invoices — tiles, sums per month (of a year) or per year, the customers billed most,
 * tables and the filtered invoices, CSV export. Filters live in the query string (`jahr`, `monat`, `kunde`, `status`,
 * `quelle`), so a view can be shared. Sums count issued and paid invoices like the list (report.ts); the charts are
 * plain HTML/CSS, their numbers are in the tables below them.
 */
@Component({
  selector: 'app-reports',
  templateUrl: './reports.component.html',
  styleUrl: './reports.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, EmptyStateComponent],
})
export class ReportsComponent {
  private api = inject(InvoiceApiService);
  private router = inject(Router);

  readonly jahr = input<string>();
  readonly monat = input<string>();
  readonly kunde = input<string>();
  readonly status = input<string>();
  readonly quelle = input<string>();

  readonly invoices = signal<Invoice[] | null>(null);
  readonly failed = signal(false);

  readonly allYears = ALL_YEARS;
  readonly months = MONTHS;
  readonly states = STATES;
  readonly labels = STATE_LABELS;
  readonly money = formatMoney;
  readonly formatDate = formatDate;
  readonly cents = (total: number | null) => formatMoney(toCents(total));
  private today = today();

  readonly years = computed(() => yearsOf(this.invoices() ?? []));
  readonly filter = computed<ReportFilter>(() => {
    // Only a year with invoices (or all); anything else falls back to the newest.
    const wanted = this.jahr();
    const year =
      wanted === ALL_YEARS || (wanted && this.years().includes(wanted))
        ? wanted
        : (this.years()[0] ?? ALL_YEARS);
    const month = Number(this.monat());
    const state = this.status() as InvoiceState | undefined;
    const source = this.quelle();
    return {
      year,
      month: year !== ALL_YEARS && month >= 1 && month <= 12 ? month : null,
      customer: this.kunde() || null,
      state: state && STATES.includes(state) ? state : null,
      source: source === 'app' || source === 'import' ? source : null,
    };
  });

  /** The customers with invoices, by name (the filter's options). */
  readonly customers = computed(() => {
    const byId = new Map<string, string>();
    for (const invoice of this.invoices() ?? []) {
      if (invoice.customer) byId.set(invoice.customer.documentId, invoice.customer.name);
    }
    // A stale link: the select still shows it, so it can be reset.
    const chosen = this.kunde();
    if (chosen && this.invoices() && !byId.has(chosen)) byId.set(chosen, 'Kunde ohne Rechnungen');
    return [...byId]
      .map(([documentId, name]) => ({ documentId, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  });

  readonly shown = computed(() => filterInvoices(this.invoices() ?? [], this.filter()));
  readonly kpis = computed(() => kpis(this.shown(), this.today));
  /** The periods are drawn without the month filter: the chosen month is highlighted instead. */
  readonly periods = computed(() => {
    const filter = this.filter();
    return periods(filterInvoices(this.invoices() ?? [], { ...filter, month: null }), filter.year);
  });
  readonly periodMax = computed(() =>
    niceMax(Math.max(0, ...this.periods().map((period) => period.billed)))
  );
  readonly ticks = computed(() => {
    const max = this.periodMax();
    return [max, max / 2, 0];
  });
  readonly customerSums = computed(() => byCustomer(this.shown()));
  readonly topCustomers = computed(() => this.customerSums().slice(0, TOP_CUSTOMERS));
  readonly customerMax = computed(() =>
    Math.max(1, ...this.topCustomers().map((row) => row.billed))
  );
  readonly filtered = computed(() => {
    const { month, customer, state, source } = this.filter();
    return !!(month || customer || state || source);
  });
  readonly title = computed(() => {
    const { year, month } = this.filter();
    if (year === ALL_YEARS) return 'Alle Jahre';
    return month ? `${MONTHS[month - 1]} ${year}` : year;
  });

  constructor() {
    void this.load();
  }

  async load() {
    this.failed.set(false);
    try {
      this.invoices.set(await this.api.list());
    } catch {
      this.failed.set(true);
    }
  }

  /** Height of a bar segment in % of the axis. */
  height(cents: number) {
    return `${(cents / this.periodMax()) * 100}%`;
  }

  width(cents: number) {
    return `${Math.max(1, (cents / this.customerMax()) * 100)}%`;
  }

  /** Short axis label: € 0 / € 2.500 / € 12K. */
  tick(cents: number) {
    const euros = cents / 100;
    return euros >= 10_000
      ? `€ ${Math.round(euros / 1000)}K`
      : `€ ${euros.toLocaleString('de-AT')}`;
  }

  /** Sets query parameters (null removes one); the month goes with the year. */
  set(params: Partial<Record<'jahr' | 'monat' | 'kunde' | 'status' | 'quelle', string | null>>) {
    void this.router.navigate([], {
      queryParams: params,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  selectYear(year: string) {
    this.set({ jahr: year, monat: null });
  }

  /** A period column/row: a month narrows the year to it (again: back to the year), a year opens it. */
  selectPeriod(key: string) {
    const { year, month } = this.filter();
    if (year === ALL_YEARS) this.selectYear(key);
    else this.set({ monat: month === Number(key) ? null : key });
  }

  selectCustomer(customer: string | null) {
    this.set({ kunde: this.filter().customer === customer ? null : customer });
  }

  reset() {
    this.set({ monat: null, kunde: null, status: null, quelle: null });
  }

  exportCsv() {
    const { year, month } = this.filter();
    const blob = new Blob([BOM + toCsv(this.shown())], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Rechnungen_${year}${month ? `_${String(month).padStart(2, '0')}` : ''}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}
