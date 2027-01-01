import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@hvtdp/environment';
import { provideTestDependencies } from '@hvtdp/testing';
import { TemplateApiService } from './template-api.service';

const BASE = `${environment.invoicesCmsUrl}/api`;

describe('TemplateApiService', () => {
  let api: TemplateApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    api = TestBed.inject(TemplateApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists templates without their content and saves HTML templates', async () => {
    const list = api.list();
    const request = http.expectOne((r) => r.url === `${BASE}/invoice-templates`);
    // Without html/footerHtml: inline images make them large.
    expect(request.request.params.keys().filter((key) => key.startsWith('fields'))).toHaveLength(4);
    expect(request.request.params.get('fields[1]')).toBe('kind');
    request.flush({ data: [{ documentId: 't1' }], meta: { pagination: { pageCount: 1 } } });
    expect((await list).map((template) => template.documentId)).toEqual(['t1']);

    const draft = {
      name: ' Brief ',
      html: '<p>x</p>',
      footerHtml: '',
      page: { top: 20, right: 20, bottom: 20, left: 20, footer: 15, font: 'sans', size: 10 },
    } as const;
    const create = api.save(draft);
    const post = http.expectOne(`${BASE}/invoice-templates`);
    expect(post.request.method).toBe('POST');
    expect(post.request.body.data).toEqual({ ...draft, name: 'Brief', kind: 'html' });
    post.flush({ data: { documentId: 't2' } });
    await create;

    const update = api.save(draft, 't2');
    const put = http.expectOne(`${BASE}/invoice-templates/t2`);
    expect(put.request.method).toBe('PUT');
    put.flush({ data: { documentId: 't2' } });
    await update;
  });

  it('reads the name and kind of a template without its content', async () => {
    const summary = api.summary('t1');
    const request = http.expectOne((r) => r.url === `${BASE}/invoice-templates/t1`);
    expect(request.request.params.keys()).toEqual(['fields[0]', 'fields[1]']);
    request.flush({ data: { documentId: 't1', name: 'Brief', kind: 'docx' } });
    expect((await summary).name).toBe('Brief');
  });
});
