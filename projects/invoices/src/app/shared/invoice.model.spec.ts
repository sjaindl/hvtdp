import { fiscalYearOf, invoiceYear } from './invoice.model';

describe('invoice model', () => {
  it('counts an invoice to its fiscal year, else to the year of its date', () => {
    expect(invoiceYear({ date: '2025-01-17', fiscalYear: 2024 })).toBe(2024);
    expect(invoiceYear({ date: '2025-01-17', fiscalYear: null })).toBe(2025);
    expect(invoiceYear({ date: '2025-01-17' })).toBe(2025);
  });

  it('keeps only the year before the date as fiscal year', () => {
    expect(fiscalYearOf({ date: '2025-01-17', fiscalYear: 2024 })).toBe(2024);
    expect(fiscalYearOf({ date: '2025-01-17', fiscalYear: 2025 })).toBeNull();
    // After the date moved to another year, the old choice no longer applies.
    expect(fiscalYearOf({ date: '2026-01-17', fiscalYear: 2024 })).toBeNull();
  });
});
