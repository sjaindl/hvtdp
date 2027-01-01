import { PaymentTerm } from './payment-term.model';
import { addDays, isOverdue, issuedPayment, paymentOf, termChoices, termSummary } from './payment';

const term = (values: Partial<PaymentTerm>): PaymentTerm => ({
  documentId: 't',
  name: 'Term',
  dueDays: 30,
  discountPercent: null,
  discountDays: null,
  text: null,
  active: true,
  ...values,
});
const items = [{ description: 'Sponsoring', quantity: 1, unitPrice: 333.33 }];

describe('payment', () => {
  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-26', 30)).toBe('2027-01-25');
    expect(addDays('2028-02-15', 14)).toBe('2028-02-29');
  });

  it('computes due date, Skonto and the text like Strapi', () => {
    expect(paymentOf(term({}), '2026-12-26', items)).toEqual({
      text: 'Zahlbar bis 25.01.2027 ohne Abzug.',
      dueDate: '2027-01-25',
      discountPercent: null,
      discountUntil: null,
      discountCents: 0,
      payableCents: 33333,
    });
    const skonto = paymentOf(
      term({ discountPercent: '2.5', discountDays: 14 }),
      '2026-12-26',
      items
    )!;
    expect(skonto.discountCents).toBe(833);
    expect(skonto.payableCents).toBe(32500);
    expect(skonto.text).toBe(
      'Zahlbar bis 09.01.2027 mit 2,5 % Skonto (€ 8,33) oder bis 25.01.2027 ohne Abzug.'
    );
    expect(paymentOf(term({ dueDays: 0 }), '2026-12-26', items)!.text).toBe(
      'Zahlbar sofort ohne Abzug.'
    );
    expect(paymentOf(term({ text: '30 Tage netto' }), '2026-12-26', items)!.text).toBe(
      '30 Tage netto'
    );
    expect(paymentOf(null, '2026-12-26', items)).toBeNull();
  });

  it('reads an issued invoice and tells overdue ones', () => {
    const issued = {
      paymentTerms: 'Zahlbar …',
      dueDate: '2027-01-25',
      discountPercent: '2.00',
      discountUntil: '2027-01-09',
      items,
    };
    expect(issuedPayment(issued).discountCents).toBe(667);
    expect(issuedPayment({ ...issued, discountUntil: null }).discountPercent).toBeNull();
    expect(isOverdue({ state: 'issued', dueDate: '2027-01-25' }, '2027-01-26')).toBe(true);
    expect(isOverdue({ state: 'issued', dueDate: '2027-01-25' }, '2027-01-25')).toBe(false);
    expect(isOverdue({ state: 'paid', dueDate: '2027-01-25' }, '2027-02-01')).toBe(false);
  });

  it('summarizes a term', () => {
    expect(termSummary(term({}))).toBe('30 Tage');
    expect(termSummary(term({ discountPercent: 2, discountDays: 14 }))).toBe(
      '30 Tage, 14 Tage 2 % Skonto'
    );
  });

  it('offers the active terms and the chosen one', () => {
    const terms = [
      term({ documentId: 'a' }),
      term({ documentId: 'b', active: false }),
      term({ documentId: 'c', active: false }),
    ];
    expect(termChoices(terms, 'b').map((t) => t.documentId)).toEqual(['a', 'b']);
    expect(termChoices(terms, null).map((t) => t.documentId)).toEqual(['a']);
  });
});
