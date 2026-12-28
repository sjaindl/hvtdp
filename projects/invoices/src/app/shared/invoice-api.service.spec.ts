import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@hvtdp/environment';
import { provideTestDependencies } from '@hvtdp/testing';
import { InvoiceApiService, SettingsDraft } from './invoice-api.service';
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

  it('searches customers by name and saves them with their address', async () => {
    const search = api.searchCustomers(' muster  gmbh ');
    const request = http.expectOne(
      (r) => r.url === `${BASE}/customers` && r.params.has('filters[name][$containsi]')
    );
    expect(request.request.params.get('filters[name][$containsi]')).toBe('muster  gmbh');
    expect(request.request.params.get('populate[paymentTerm]')).toBe('true');
    request.flush({ data: [{ documentId: 'c2', name: 'Muster GmbH Graz' }] });
    // The exact name comes first, even when the page of names containing it misses it.
    // Names are compared in code (SQLite's $eqi folds only ASCII letters).
    const all = http.expectOne(
      (r) => r.url === `${BASE}/customers` && r.params.get('pagination[page]') === '1'
    );
    all.flush({
      data: [
        { documentId: 'c3', name: 'Müller GmbH' },
        { documentId: 'c1', name: 'Muster GmbH' },
      ],
      meta: { pagination: { pageCount: 1 } },
    });
    expect((await search).map((c) => c.name)).toEqual(['Muster GmbH', 'Muster GmbH Graz']);

    const save = api.saveCustomer(
      {
        name: ' Muster GmbH ',
        address: { street: 'Hauptplatz 1', zip: '' },
        email: ' ',
        notes: null,
        paymentTerm: 't1',
      },
      'c1'
    );
    const put = http.expectOne((r) => r.url === `${BASE}/customers/c1`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body.data).toEqual({
      name: 'Muster GmbH',
      address: { addition: null, street: 'Hauptplatz 1', zip: null, city: null, country: null },
      email: null,
      notes: null,
      paymentTerm: 't1',
    });
    put.flush({ data: { documentId: 'c1' } });
    await save;
  });

  it('filters the list by customer and saves payment terms as numbers', async () => {
    const list = api.list('c1');
    const request = http.expectOne((r) => r.url === `${BASE}/invoices`);
    expect(request.request.params.get('filters[customer][documentId][$eq]')).toBe('c1');
    request.flush({ data: [], meta: { pagination: { pageCount: 1 } } });
    await list;

    const save = api.savePaymentTerm({
      name: 'Skonto',
      dueDays: '30' as unknown as number,
      discountPercent: '2,5',
      discountDays: null,
      text: ' ',
      active: true,
    });
    const post = http.expectOne(`${BASE}/payment-terms`);
    expect(post.request.method).toBe('POST');
    expect(post.request.body.data).toEqual({
      name: 'Skonto',
      dueDays: 30,
      discountPercent: 2.5,
      discountDays: null,
      text: null,
      active: true,
    });
    post.flush({ data: { documentId: 't9' } });
    await save;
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

  it('uploads one file for reading and fetches its PDF', async () => {
    const file = new File(['%PDF'], '2024_12_01_01.pdf', { type: 'application/pdf' });
    const parse = api.parseImport(file);
    const request = http.expectOne(`${BASE}/invoices/import/parse`);
    expect(request.request.method).toBe('POST');
    const body = request.request.body as FormData;
    expect((body.get('file') as File).name).toBe('2024_12_01_01.pdf');
    expect(body.get('mode')).toBe('standard');
    request.flush({ data: { hash: 'abc', name: file.name, errors: [], warnings: [] } });
    expect((await parse).hash).toBe('abc');

    const pdf = api.importPdf('abc');
    http.expectOne(`${BASE}/invoices/import/abc`).flush(new Blob(['%PDF']));
    await pdf;

    const advanced = api.parseImport(file, 'advanced');
    const second = http.expectOne(`${BASE}/invoices/import/parse`);
    expect((second.request.body as FormData).get('mode')).toBe('advanced');
    second.flush({ data: { hash: 'abc', mode: 'advanced', errors: [], warnings: [] } });
    expect((await advanced).mode).toBe('advanced');
  });

  it('asks whether the import service answers, also for the unsaved settings', async () => {
    const status = api.importServiceStatus();
    http
      .expectOne(`${BASE}/invoices/import/service`)
      .flush({ data: { enabled: true, available: false, message: 'nicht erreichbar' } });
    expect((await status).available).toBe(false);

    const check = api.checkImportService({
      importServiceUrl: ' http://localhost:8000 ',
      importServiceKey: '',
      importServiceProvider: null,
    } as SettingsDraft);
    const request = http.expectOne(`${BASE}/invoice-setting/service-check`);
    expect(request.request.method).toBe('POST');
    // An empty key: none sent, Strapi uses the stored one (for the stored address).
    expect(request.request.body).toEqual({ url: 'http://localhost:8000', provider: null });
    request.flush({ data: { available: true, message: null, ocr: true, model: 'qwen2.5:7b' } });
    expect((await check).model).toBe('qwen2.5:7b');

    // Removed but not saved yet: checked without a key.
    const removed = api.checkImportService({
      importServiceUrl: 'http://localhost:8000',
      importServiceKey: null,
      importServiceProvider: 'ollama',
    } as SettingsDraft);
    const again = http.expectOne(`${BASE}/invoice-setting/service-check`);
    expect(again.request.body).toEqual({
      url: 'http://localhost:8000',
      key: null,
      provider: 'ollama',
    });
    again.flush({
      data: { available: false, message: 'Import-Dienst: API-Schlüssel fehlt oder ist falsch.' },
    });
    expect((await removed).available).toBe(false);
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
    const done = api.importInvoice('abc', '2024_12_01_01.pdf', invoice);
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
  it('saves the settings with the vocabulary trimmed and the term as documentId', async () => {
    const vocabulary = {
      number: [' Rechnung Nr. ', ''],
      date: ['Datum'],
      serviceDate: [],
      subject: [],
      paymentTerms: [],
      total: ['Gesamt'],
      itemHeader: [['Beschreibung '], ['Menge']] as [string[], string[]],
      afterItems: [],
      salutation: [],
      recipientPrefix: [],
      recipientAddition: [],
      currency: ['€'],
    };
    const save = api.saveSettings({
      subject: ' Sponsoring ',
      salutation: '',
      intro: null,
      paymentTerm: 't1',
      numberPattern: ' RE-{JJJJ}-{NNN} ',
      numberReset: 'yearly',
      fileNamePattern: '',
      vocabulary,
      importServiceEnabled: true,
      importServiceUrl: ' http://localhost:8000 ',
      importServiceProvider: null,
      importServiceKeySet: true,
      importServiceKey: '',
      infoMailEnabled: true,
      infoMailTo: ' kassa@verein.example ',
      infoMailSubject: '',
      infoMailText: null,
      mailConfigured: false,
    });
    const request = http.expectOne((r) => r.url === `${BASE}/invoice-setting`);
    expect(request.request.method).toBe('PUT');
    const { data } = request.request.body;
    expect(data).toMatchObject({
      subject: 'Sponsoring',
      salutation: null,
      paymentTerm: 't1',
      numberPattern: 'RE-{JJJJ}-{NNN}',
      fileNamePattern: null,
      importServiceEnabled: true,
      importServiceUrl: 'http://localhost:8000',
      infoMailEnabled: true,
      infoMailTo: 'kassa@verein.example',
      infoMailSubject: null,
      infoMailText: null,
    });
    expect('mailConfigured' in data).toBe(false);
    // An empty key isn't sent (Strapi keeps the stored one); the page never gets it back.
    expect('importServiceKey' in JSON.parse(JSON.stringify(data))).toBe(false);
    expect('importServiceKeySet' in data).toBe(false);
    expect(data.vocabulary.number).toEqual(['Rechnung Nr.']);
    expect(data.vocabulary.itemHeader).toEqual([['Beschreibung'], ['Menge']]);
    request.flush({ data: { subject: 'Sponsoring' } });
    expect((await save).subject).toBe('Sponsoring');
  });

  it('sends a new import service key, and null to remove the stored one', async () => {
    const draft = (importServiceKey: string | null) =>
      ({
        numberPattern: '{JJJJ}{NN}',
        vocabulary: {},
        importServiceEnabled: false,
        importServiceKey,
      }) as unknown as SettingsDraft;
    const keyOf = async (importServiceKey: string | null) => {
      const save = api.saveSettings(draft(importServiceKey));
      const request = http.expectOne((r) => r.url === `${BASE}/invoice-setting`);
      const key = request.request.body.data.importServiceKey;
      request.flush({ data: {} });
      await save;
      return key;
    };
    expect(await keyOf(' geheim ')).toBe('geheim');
    expect(await keyOf(null)).toBeNull();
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

    const test = api.testMail('a@x.at');
    const request = http.expectOne(`${BASE}/invoice-setting/mail-test`);
    expect(request.request.body).toEqual({ to: 'a@x.at' });
    request.flush({ data: { sent: true, error: null } });
    expect((await test).sent).toBe(true);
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
