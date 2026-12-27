import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@hvtdp/environment';
import { provideTestDependencies } from '@hvtdp/testing';
import { InvoiceApiService } from './invoice-api.service';
import { ImportInvoice, InvoiceDraft } from './invoice.model';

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

  it('loads the recipients once, latest first, until an invoice is written', async () => {
    const recipients = api.recipients();
    const request = http.expectOne((r) => r.url === `${BASE}/invoices`);
    expect(request.request.params.get('fields[0]')).toBe('date');
    request.flush({
      data: [
        { documentId: 'a', recipient: { name: 'Muster GmbH', city: 'Graz' } },
        { documentId: 'b', recipient: { name: 'Muster GmbH ', city: 'Wien' } },
        { documentId: 'c', recipient: { name: 'Verein' } },
      ],
      meta: { pagination: { pageCount: 1 } },
    });
    expect((await recipients).map((r) => r.city ?? r.name)).toEqual(['Graz', 'Verein']);
    expect(await api.recipients()).toBe(await recipients);

    const removed = api.remove('a');
    http.expectOne(`${BASE}/invoices/a`).flush(null);
    await removed;
    void api.recipients();
    http
      .expectOne((r) => r.url === `${BASE}/invoices`)
      .flush({ data: [], meta: { pagination: { pageCount: 1 } } });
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

  it('uploads one file for reading and fetches its PDF', async () => {
    const file = new File(['%PDF'], '2024_12_01_01.pdf', { type: 'application/pdf' });
    const parse = api.parseImport(file);
    const request = http.expectOne(`${BASE}/invoices/import/parse`);
    expect(request.request.method).toBe('POST');
    const body = request.request.body as FormData;
    expect((body.get('file') as File).name).toBe('2024_12_01_01.pdf');
    request.flush({ data: { hash: 'abc', name: file.name, errors: [], warnings: [] } });
    expect((await parse).hash).toBe('abc');

    const pdf = api.importPdf('abc');
    http.expectOne(`${BASE}/invoices/import/abc`).flush(new Blob(['%PDF']));
    await pdf;
  });

  it('imports the reviewed invoice with number, state and payment date', async () => {
    const invoice = {
      number: ' 2024120101 ',
      date: '2024-12-01',
      serviceDate: null,
      subject: 'Sponsoring',
      salutation: '',
      intro: '',
      paymentTerms: '',
      recipient: { name: 'Muster GmbH' },
      items: [{ description: 'Sponsoring', quantity: 1, unitPrice: 150 }],
      state: 'paid',
      paidAt: '',
    } as ImportInvoice;
    const done = api.importInvoice('abc', '2024_12_01_01.pdf', invoice);
    const request = http.expectOne(`${BASE}/invoices/import`);
    expect(request.request.body.hash).toBe('abc');
    expect(request.request.body.name).toBe('2024_12_01_01.pdf');
    expect(request.request.body.data).toMatchObject({
      number: '2024120101',
      state: 'paid',
      paidAt: '2024-12-01',
      recipient: { name: 'Muster GmbH', street: null },
    });
    request.flush({ data: { documentId: 'doc-9' } });
    expect((await done).documentId).toBe('doc-9');

    const open = api.importInvoice('def', 'x.pdf', {
      ...invoice,
      state: 'issued',
      paidAt: '2024-12-05',
    });
    const second = http.expectOne(`${BASE}/invoices/import`);
    expect(second.request.body.data.paidAt).toBeNull();
    second.flush({ data: { documentId: 'doc-10' } });
    await open;
  });
});
