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

  it('filters the list by customer', async () => {
    const list = api.list('c1');
    const request = http.expectOne((r) => r.url === `${BASE}/invoices`);
    expect(request.request.params.get('filters[customer][documentId][$eq]')).toBe('c1');
    request.flush({ data: [], meta: { pagination: { pageCount: 1 } } });
    await list;
  });

  it('sends only the editor fields, items without ids and as numbers', async () => {
    const draft = {
      date: '2026-12-26',
      serviceDate: '',
      subject: 'Sponsoring',
      salutation: 'Hallo',
      intro: 'Danke',
      customer: 'c1',
      paymentTerm: '',
      recipient: { name: 'Muster GmbH', street: '' },
      items: [{ id: 7, description: 'Banden', quantity: '2', unitPrice: '125.5', unit: '' }],
    } as unknown as InvoiceDraft;
    const update = api.update('doc-1', draft);
    const request = http.expectOne((r) => r.url === `${BASE}/invoices/doc-1`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.data.serviceDate).toBeNull();
    expect(request.request.body.data.recipient.street).toBeNull();
    expect(request.request.body.data.items).toEqual([
      { description: 'Banden', quantity: 2, unit: null, unitPrice: 125.5 },
    ]);
    expect(request.request.body.data.number).toBeUndefined();
    expect(request.request.body.data.customer).toBe('c1');
    expect(request.request.body.data.paymentTerm).toBeNull();
    expect(request.request.body.data.paymentTerms).toBeUndefined();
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

  it('downloads the stored PDF with its file name', async () => {
    const named = api.storedPdf('doc-1');
    http.expectOne(`${BASE}/invoices/doc-1/pdf`).flush(new Blob(['%PDF']), {
      headers: { 'Content-Disposition': 'inline; filename="2026_11_06_01.pdf"' },
    });
    expect((await named).name).toBe('2026_11_06_01.pdf');
    const unnamed = api.storedPdf('doc-1');
    http.expectOne(`${BASE}/invoices/doc-1/pdf`).flush(new Blob(['%PDF']));
    expect((await unnamed).name).toBeNull();
  });

  it('issues with the info mail result and sends it again', async () => {
    const issue = api.issue('d1');
    http
      .expectOne((r) => r.method === 'POST' && r.url === `${BASE}/invoices/d1/issue`)
      .flush({
        data: { documentId: 'd1', number: '2026122801' },
        meta: { mail: { sent: false, error: 'kein SMTP' } },
      });
    expect(await issue).toEqual({
      invoice: { documentId: 'd1', number: '2026122801' },
      mail: { sent: false, error: 'kein SMTP' },
    });

    const off = api.issue('d2');
    http
      .expectOne(`${BASE}/invoices/d2/issue`)
      .flush({ data: { documentId: 'd2' }, meta: { mail: null } });
    expect((await off).mail).toBeNull();

    const again = api.sendInfoMail('d1');
    http.expectOne(`${BASE}/invoices/d1/info-mail`).flush({ data: { sent: true, error: null } });
    expect((await again).sent).toBe(true);
  });

  it('deletes an invoice, an issued one with its number', async () => {
    const draft = api.remove('d1');
    const plain = http.expectOne((r) => r.url === `${BASE}/invoices/d1/remove`);
    expect(plain.request.method).toBe('DELETE');
    expect(plain.request.params.has('confirm')).toBe(false);
    plain.flush({ data: { documentId: 'd1' } });
    await draft;

    const issued = api.remove('d2', '2026122801');
    const confirmed = http.expectOne((r) => r.url === `${BASE}/invoices/d2/remove`);
    expect(confirmed.request.params.get('confirm')).toBe('2026122801');
    confirmed.flush({ data: { documentId: 'd2' } });
    await issued;
  });
});
