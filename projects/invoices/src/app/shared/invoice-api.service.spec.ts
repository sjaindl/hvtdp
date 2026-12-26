import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@hvtdp/environment';
import { provideTestDependencies } from '@hvtdp/testing';
import { InvoiceApiService } from './invoice-api.service';
import { InvoiceDraft } from './invoice.model';

const BASE = `${environment.invoicesCmsUrl}/api`;

describe('InvoiceApiService', () => {
  let api: InvoiceApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    api = TestBed.inject(InvoiceApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads all pages of the list', async () => {
    const list = api.list();
    const first = http.expectOne(
      (r) => r.url === `${BASE}/invoices` && r.params.get('pagination[page]') === '1'
    );
    first.flush({ data: [{ documentId: 'a' }], meta: { pagination: { pageCount: 2 } } });
    const second = await vi.waitFor(() =>
      http.expectOne(
        (r) => r.url === `${BASE}/invoices` && r.params.get('pagination[page]') === '2'
      )
    );
    second.flush({ data: [{ documentId: 'b' }], meta: { pagination: { pageCount: 2 } } });
    expect((await list).map((invoice) => invoice.documentId)).toEqual(['a', 'b']);
  });

  it('sends only the editor fields, items without ids and as numbers', async () => {
    const draft = {
      date: '2026-12-26',
      serviceDate: '',
      subject: 'Sponsoring',
      salutation: 'Hallo',
      intro: 'Danke',
      paymentTerms: '30 Tage netto',
      recipient: { name: 'Muster GmbH', street: '' },
      items: [{ id: 7, description: 'Banden', quantity: '2', unitPrice: '125.5', unit: '' }],
    } as unknown as InvoiceDraft;
    const update = api.update('doc-1', draft);
    const request = http.expectOne(`${BASE}/invoices/doc-1`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.data.serviceDate).toBeNull();
    expect(request.request.body.data.recipient.street).toBeNull();
    expect(request.request.body.data.items).toEqual([
      { description: 'Banden', quantity: 2, unit: null, unitPrice: 125.5 },
    ]);
    expect(request.request.body.data.number).toBeUndefined();
    request.flush({ data: { documentId: 'doc-1' } });
    await update;
  });

  it('fetches the preview of a draft and the stored PDF of an issued invoice', async () => {
    const preview = api.pdf('doc-1', false);
    http.expectOne(`${BASE}/invoices/doc-1/preview`).flush(new Blob(['%PDF']));
    await preview;
    const stored = api.pdf('doc-1', true);
    http.expectOne(`${BASE}/invoices/doc-1/pdf`).flush(new Blob(['%PDF']));
    await stored;
  });
});
