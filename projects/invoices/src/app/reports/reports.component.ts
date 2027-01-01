import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { InvoiceApiService } from '../shared/invoice-api.service';
import { ALL_YEARS, Invoice, InvoiceState, STATE_LABELS, yearsOf } from '../shared/invoice.model';
import { downloadBlob } from '../shared/download';
import { formatDate, formatMoney, toCents, today } from '../shared/money';
import {
  MONTHS,
  Period,
  ReportFilter,
  byCustomer,
  filterInvoices,
  kpis,
  monthOf,
  niceMax,
  periods,
  toCsv,
} from './report';

/** Height of the stub of a period with only drafts or cancelled invoices (reports.component.css `.stub`). */
const STUB_PX = 4;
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
  private document = inject(DOCUMENT);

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
  /** Today, for „Überfällig“; moves on at midnight while the page stays open. */
  private readonly today = signal(today());
  private midnightTimer: ReturnType<typeof setTimeout> | undefined;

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

  /** The invoices of the filter but its month: the periods are drawn without it (the month is highlighted). */
  private readonly ofYear = computed(() =>
    filterInvoices(this.invoices() ?? [], { ...this.filter(), month: null })
  );
  readonly shown = computed(() => {
    const { month } = this.filter();
    return month ? this.ofYear().filter((invoice) => monthOf(invoice) === month) : this.ofYear();
  });
  readonly kpis = computed(() => kpis(this.shown(), this.today()));
  readonly periods = computed(() => periods(this.ofYear(), this.filter().year));
  readonly periodMax = computed(() =>
    niceMax(Math.max(0, ...this.periods().map((period) => period.billed)))
  );
  /** Whether a period has drafts or cancelled invoices (the legend explains the stub then). */
  readonly uncounted = computed(() =>
    this.periods().some((period) => period.invoices > period.count)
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
    this.scheduleMidnight();
    inject(DestroyRef).onDestroy(() => clearTimeout(this.midnightTimer));
  }

  private scheduleMidnight() {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    this.midnightTimer = setTimeout(() => {
      this.today.set(today());
      this.scheduleMidnight();
    }, midnight.getTime() - now.getTime());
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

  /** The tooltip sits just above the column's bar (or stub). */
  tooltipBottom(period: Period) {
    const bar = period.billed
      ? this.height(period.billed)
      : period.invoices
        ? `${STUB_PX}px`
        : '0px';
    return `calc(${bar} + 6px)`;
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
    const name = `Rechnungen_${year}${month ? `_${String(month).padStart(2, '0')}` : ''}.csv`;
    downloadBlob(this.document, blob, name);
  }
}
