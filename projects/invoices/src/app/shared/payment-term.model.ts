/**
 * Due in `dueDays` days, optionally `discountPercent` Skonto within `discountDays` (`api::payment-term.payment-term`).
 * The PDF shows `text`, or a text generated from the days (`shared/payment.ts`).
 */
export interface PaymentTerm {
  documentId: string;
  name: string;
  dueDays: number;
  discountPercent: number | string | null;
  discountDays: number | null;
  text: string | null;
  /** Inactive terms aren't offered for new invoices any more. */
  active: boolean;
}

/** What a payment term means for one invoice (amounts in cents). */
export interface Payment {
  text: string;
  dueDate: string | null;
  discountPercent: number | null;
  discountUntil: string | null;
  discountCents: number;
  payableCents: number;
}
