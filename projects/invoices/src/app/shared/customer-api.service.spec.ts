import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@hvtdp/environment';
import { provideTestDependencies } from '@hvtdp/testing';
import { CustomerApiService } from './customer-api.service';

const BASE = `${environment.invoicesCmsUrl}/api`;

describe('CustomerApiService', () => {
  let api: CustomerApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    api = TestBed.inject(CustomerApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('searches customers by name and saves them with their address', async () => {
    const search = api.search(' muster  gmbh ');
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

    const save = api.save(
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
});
