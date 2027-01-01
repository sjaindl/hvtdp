import {
  formatDate,
  formatMoney,
  invoiceSums,
  itemCents,
  toCents,
  today,
  totalCents,
} from './money';

describe('money', () => {
  it('computes in cents like Strapi', () => {
    expect(toCents('12,5')).toBe(1250);
    expect(itemCents({ description: '', quantity: 3, unitPrice: 0.1 })).toBe(30);
    expect(itemCents({ description: '', quantity: 1.5, unitPrice: 19.99 })).toBe(2999);
    expect(
      totalCents([
        { description: '', quantity: 1, unitPrice: 1500 },
        { description: '', quantity: 2, unitPrice: 125.5 },
      ])
    ).toBe(175100);
  });

  it('formats as on the club invoices', () => {
    expect(formatMoney(50000)).toBe('€ 500.-');
    expect(formatMoney(175100)).toBe('€ 1.751.-');
    expect(formatMoney(12550)).toBe('€ 125,50');
    expect(formatMoney(0)).toBe('€ 0.-');
    expect(formatDate('2026-12-26')).toBe('26.12.2026');
    expect(formatDate(null)).toBe('');
    expect(today(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('sums billed and open invoices; drafts and cancelled ones do not count', () => {
    expect(
      invoiceSums([
        { state: 'issued', total: 100 },
        { state: 'paid', total: 50.5 },
        { state: 'draft', total: 20 },
        { state: 'cancelled', total: 30 },
      ])
    ).toEqual({ count: 2, billed: 15050, paid: 5050, open: 10000 });
  });
});
