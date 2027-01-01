import { Invoice } from './invoice.model';
import { PaymentTerm } from './payment-term.model';

/** Address lines (a customer's; the name is the customer's own field). */
export interface Address {
  addition?: string | null;
  street?: string | null;
  zip?: string | null;
  city?: string | null;
  country?: string | null;
}

/** A recipient of invoices (`api::customer.customer`). */
export interface Customer {
  documentId: string;
  name: string;
  address: Address | null;
  email: string | null;
  notes: string | null;
  /** The customer's default payment term (populated). */
  paymentTerm?: PaymentTerm | null;
  /** Their invoices, when populated (only the fields the customer pages need). */
  invoices?: Pick<Invoice, 'documentId' | 'state' | 'total'>[];
}
