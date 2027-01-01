import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@hvtdp/environment';
import { provideTestDependencies } from '@hvtdp/testing';
import { PaymentTermApiService } from './payment-term-api.service';

const BASE = `${environment.invoicesCmsUrl}/api`;

describe('PaymentTermApiService', () => {
  let api: PaymentTermApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    api = TestBed.inject(PaymentTermApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('saves payment terms as numbers', async () => {
    const save = api.save({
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
});
