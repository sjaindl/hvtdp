import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@hvtdp/environment';
import { provideTestDependencies } from '@hvtdp/testing';
import { SettingsApiService, SettingsDraft } from './settings-api.service';

const BASE = `${environment.invoicesCmsUrl}/api`;

describe('SettingsApiService', () => {
  let api: SettingsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    api = TestBed.inject(SettingsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the look from the public brand route', async () => {
    const brand = api.brand();
    const request = http.expectOne(`${BASE}/invoice-setting/brand`);
    expect(request.request.params.keys()).toEqual([]);
    request.flush({
      data: { brand: 'blau', brandPrimary: '#7c3aed', brandHeader: null, brandGlow: null },
    });
    expect((await brand).brandPrimary).toBe('#7c3aed');
  });

  it('checks the unsaved import service settings', async () => {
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
    const save = api.save({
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
      infoMailDefaults: { subject: 'Rechnung {nummer}', text: 'Text' },
      brand: 'blau',
      brandPrimary: ' #2563EB ',
      brandHeader: '',
      brandGlow: null,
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
    expect('infoMailDefaults' in data).toBe(false);
    // An empty key isn't sent (Strapi keeps the stored one); the page never gets it back.
    expect('importServiceKey' in JSON.parse(JSON.stringify(data))).toBe(false);
    expect('importServiceKeySet' in data).toBe(false);
    expect(data).toMatchObject({
      brand: 'blau',
      brandPrimary: '#2563eb',
      brandHeader: null,
      brandGlow: null,
    });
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
      const save = api.save(draft(importServiceKey));
      const request = http.expectOne((r) => r.url === `${BASE}/invoice-setting`);
      const key = request.request.body.data.importServiceKey;
      request.flush({ data: {} });
      await save;
      return key;
    };
    expect(await keyOf(' geheim ')).toBe('geheim');
    expect(await keyOf(null)).toBeNull();
  });

  it('sends a test mail', async () => {
    const test = api.testMail('a@x.at');
    const request = http.expectOne(`${BASE}/invoice-setting/mail-test`);
    expect(request.request.body).toEqual({ to: 'a@x.at' });
    request.flush({ data: { sent: true, error: null } });
    expect((await test).sent).toBe(true);
  });
});
