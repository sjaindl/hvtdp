import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@hvtdp/environment';
import { provideTestDependencies } from '@hvtdp/testing';
import { ImportApiService } from './import-api.service';
import { ImportInvoice } from './import.model';

const BASE = `${environment.invoicesCmsUrl}/api`;

describe('ImportApiService', () => {
  let api: ImportApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    api = TestBed.inject(ImportApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uploads one file for reading and fetches its PDF', async () => {
    const file = new File(['%PDF'], '2024_12_01_01.pdf', { type: 'application/pdf' });
    const parse = api.parse(file);
    const request = http.expectOne(`${BASE}/invoices/import/parse`);
    expect(request.request.method).toBe('POST');
    const body = request.request.body as FormData;
    expect((body.get('file') as File).name).toBe('2024_12_01_01.pdf');
    expect(body.get('mode')).toBe('standard');
    request.flush({ data: { hash: 'abc', name: file.name, errors: [], warnings: [] } });
    expect((await parse).hash).toBe('abc');

    const pdf = api.pdf('abc');
    http.expectOne(`${BASE}/invoices/import/abc`).flush(new Blob(['%PDF']));
    await pdf;

    const advanced = api.parse(file, 'advanced');
    const second = http.expectOne(`${BASE}/invoices/import/parse`);
    expect((second.request.body as FormData).get('mode')).toBe('advanced');
    second.flush({ data: { hash: 'abc', mode: 'advanced', errors: [], warnings: [] } });
    expect((await advanced).mode).toBe('advanced');
  });

  it('asks whether the import service answers', async () => {
    const status = api.serviceStatus();
    http
      .expectOne(`${BASE}/invoices/import/service`)
      .flush({ data: { enabled: true, available: false, message: 'nicht erreichbar' } });
    expect((await status).available).toBe(false);
  });

  it('imports the reviewed invoice with number, state and payment date', async () => {
    const invoice = {
      number: ' 2024120101 ',
      date: '2024-12-01',
      serviceDate: null,
      subject: 'Sponsoring',
      salutation: '',
      intro: '',
      paymentTerms: '30 Tage netto',
      customer: null,
      paymentTerm: null,
      recipient: { name: 'Muster GmbH' },
      items: [{ description: 'Sponsoring', quantity: 1, unitPrice: 150 }],
      state: 'paid',
      paidAt: '',
    } as ImportInvoice;
    const done = api.create('abc', '2024_12_01_01.pdf', invoice);
    const request = http.expectOne(`${BASE}/invoices/import`);
    expect(request.request.body.hash).toBe('abc');
    expect(request.request.body.name).toBe('2024_12_01_01.pdf');
    expect(request.request.body.data).toMatchObject({
      number: '2024120101',
      state: 'paid',
      paidAt: '2024-12-01',
      paymentTerms: '30 Tage netto',
      recipient: { name: 'Muster GmbH', street: null },
    });
    request.flush({ data: { documentId: 'doc-9' } });
    expect((await done).documentId).toBe('doc-9');

    const open = api.create('def', 'x.pdf', {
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
