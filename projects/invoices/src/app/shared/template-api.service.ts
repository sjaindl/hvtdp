import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { InvoiceTemplate, TemplatePage } from './template.model';
import { StrapiClientService } from './strapi-client.service';

/** An HTML template as the designer saves it. */
export interface TemplateDraft {
  name: string;
  html: string;
  footerHtml: string;
  page: TemplatePage;
}

/** A template's content for the designer. */
export interface TemplateContent {
  html: string;
  footerHtml: string | null;
  page: TemplatePage | null;
}

/** The invoice templates: Word uploads and the designer's HTML templates. */
@Injectable({ providedIn: 'root' })
export class TemplateApiService {
  private strapi = inject(StrapiClientService);
  private http = this.strapi.http;
  private url = `${this.strapi.base}/invoice-templates`;

  /** All templates (without their content), the active one first, then by name. */
  list(): Promise<InvoiceTemplate[]> {
    // Without html/footerHtml: inline images make them large.
    return this.strapi.pages<InvoiceTemplate>('invoice-templates', {
      'fields[0]': 'name',
      'fields[1]': 'kind',
      'fields[2]': 'active',
      'fields[3]': 'updatedAt',
      'populate[file][fields][0]': 'name',
      'populate[file][fields][1]': 'url',
      'sort[0]': 'active:desc',
      'sort[1]': 'name:asc',
    });
  }

  /** A template with its content (html/footerHtml, inline images included). */
  get(documentId: string): Promise<InvoiceTemplate> {
    return this.strapi.data(
      this.http.get<{ data: InvoiceTemplate }>(`${this.url}/${documentId}`, {
        params: { 'populate[file][fields][0]': 'name' },
      })
    );
  }

  /** Name and kind of a template, without its content. */
  summary(documentId: string): Promise<Pick<InvoiceTemplate, 'documentId' | 'name' | 'kind'>> {
    return this.strapi.data(
      this.http.get<{ data: InvoiceTemplate }>(`${this.url}/${documentId}`, {
        params: { 'fields[0]': 'name', 'fields[1]': 'kind' },
      })
    );
  }

  /** Creates an HTML template, or updates it with `documentId` (Strapi cleans the markup). */
  save(draft: TemplateDraft, documentId?: string): Promise<InvoiceTemplate> {
    const data = {
      name: draft.name.trim(),
      kind: 'html',
      html: draft.html,
      footerHtml: draft.footerHtml,
      page: draft.page,
    };
    return this.strapi.save('invoice-templates', data, documentId);
  }

  /** Makes the template the active one; Strapi switches the others off. */
  async activate(documentId: string) {
    await firstValueFrom(this.http.put(`${this.url}/${documentId}`, { data: { active: true } }));
  }

  /** Refused by Strapi for the active template and one invoices were issued with. */
  remove(documentId: string) {
    return this.strapi.remove('invoice-templates', documentId);
  }

  /** A Word template (.docx), inactive until activated. */
  upload(file: File, name: string): Promise<InvoiceTemplate> {
    const form = new FormData();
    form.append('file', file);
    form.append('name', name);
    return this.strapi.data(this.http.post<{ data: InvoiceTemplate }>(`${this.url}/upload`, form));
  }

  /** A template's content for the designer (a Word template converted to HTML). */
  convert(documentId: string): Promise<TemplateContent> {
    return this.strapi.data(
      this.http.post<{ data: TemplateContent }>(`${this.url}/${documentId}/convert`, {})
    );
  }

  /** The designer's unsaved state as PDF, filled with the newest invoice (or a sample). */
  preview(draft: Omit<TemplateDraft, 'name'>): Promise<Blob> {
    return firstValueFrom(this.http.post(`${this.url}/preview`, draft, { responseType: 'blob' }));
  }
}
