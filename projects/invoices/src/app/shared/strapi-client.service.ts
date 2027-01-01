import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

import { environment } from '@hvtdp/environment';

const PAGE_SIZE = 100;

export type Params = Record<string, string | number>;

/**
 * The plumbing the API services share: the invoices Strapi's base URL, its `{ data }` responses, collections page by
 * page, and saving an entry (see the README of hvtdp-strapi-invoices for the endpoints).
 */
@Injectable({ providedIn: 'root' })
export class StrapiClientService {
  readonly http = inject(HttpClient);
  readonly base = `${environment.invoicesCmsUrl}/api`;

  /** The `data` of a Strapi response. */
  async data<T>(request: Observable<{ data: T }>): Promise<T> {
    return (await firstValueFrom(request)).data;
  }

  /** Every entry of a collection, page by page. */
  async pages<T>(collection: string, params: Params): Promise<T[]> {
    const entries: T[] = [];
    for (let page = 1; ; page++) {
      const response = await firstValueFrom(
        this.http.get<{ data: T[]; meta: { pagination: { pageCount: number } } }>(
          `${this.base}/${collection}`,
          { params: { ...params, 'pagination[page]': page, 'pagination[pageSize]': PAGE_SIZE } }
        )
      );
      entries.push(...response.data);
      if (page >= response.meta.pagination.pageCount) return entries;
    }
  }

  /** Creates an entry of the collection, or updates it with `documentId`. */
  save<T>(collection: string, data: object, documentId?: string, params: Params = {}): Promise<T> {
    const url = `${this.base}/${collection}${documentId ? `/${documentId}` : ''}`;
    return this.data(
      documentId
        ? this.http.put<{ data: T }>(url, { data }, { params })
        : this.http.post<{ data: T }>(url, { data }, { params })
    );
  }

  /** Deletes an entry of the collection (the core route, or a custom `action` below the entry, e.g. `remove`). */
  async remove(collection: string, documentId: string, action?: string, params: Params = {}) {
    const url = `${this.base}/${collection}/${documentId}${action ? `/${action}` : ''}`;
    await firstValueFrom(this.http.delete(url, { params }));
  }
}
