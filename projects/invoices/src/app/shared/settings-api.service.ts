import { Injectable, inject } from '@angular/core';

import { ImportServiceStatus } from './import.model';
import { BrandSettings, InvoiceSettings, MailResult, Vocabulary } from './settings.model';
import { StrapiClientService } from './strapi-client.service';

const SETTINGS_POPULATE = { 'populate[paymentTerm]': 'true' };

/** The settings as the settings page saves them; `paymentTerm` is a documentId. */
/** `importServiceKey`: a new key, empty keeps the stored one, null removes it. */
export type SettingsDraft = Omit<InvoiceSettings, 'paymentTerm'> & {
  paymentTerm: string | null;
  importServiceKey: string | null;
};

/** The settings: defaults for new invoices, number scheme, import vocabulary, import service and info mail. */
@Injectable({ providedIn: 'root' })
export class SettingsApiService {
  private strapi = inject(StrapiClientService);
  private url = `${this.strapi.base}/invoice-setting`;

  get(): Promise<InvoiceSettings> {
    return this.strapi.data(
      this.strapi.http.get<{ data: InvoiceSettings }>(this.url, { params: SETTINGS_POPULATE })
    );
  }

  /** Only the look; public, so the login page shows it too (Strapi passes only valid colors). */
  brand(): Promise<BrandSettings> {
    return this.strapi.data(this.strapi.http.get<{ data: BrandSettings }>(`${this.url}/brand`));
  }

  /** Strapi refuses a number scheme that can't number invoices and a vocabulary without the required words. */
  save(draft: SettingsDraft): Promise<InvoiceSettings> {
    const words = (list: string[]) => list.map((word) => word.trim()).filter(Boolean);
    const color = (value: string | null) => value?.trim().toLowerCase() || null;
    const vocabulary = Object.fromEntries(
      Object.entries(draft.vocabulary).map(([key, list]) => [
        key,
        key === 'itemHeader' ? (list as string[][]).map(words) : words(list as string[]),
      ])
    ) as unknown as Vocabulary;
    const data = {
      subject: draft.subject?.trim() || null,
      salutation: draft.salutation?.trim() || null,
      intro: draft.intro?.trim() || null,
      paymentTerm: draft.paymentTerm || null,
      numberPattern: draft.numberPattern.trim(),
      numberReset: draft.numberReset,
      fileNamePattern: draft.fileNamePattern?.trim() || null,
      vocabulary,
      importServiceEnabled: draft.importServiceEnabled,
      importServiceUrl: draft.importServiceUrl?.trim() || null,
      importServiceProvider: draft.importServiceProvider || null,
      // Left out (undefined) keeps the stored key.
      importServiceKey:
        draft.importServiceKey === null ? null : draft.importServiceKey.trim() || undefined,
      infoMailEnabled: draft.infoMailEnabled,
      infoMailTo: draft.infoMailTo?.trim() || null,
      infoMailSubject: draft.infoMailSubject?.trim() || null,
      infoMailText: draft.infoMailText?.trim() || null,
      brand: draft.brand ?? 'pink',
      brandPrimary: color(draft.brandPrimary),
      brandHeader: color(draft.brandHeader),
      brandGlow: color(draft.brandGlow),
    };
    return this.strapi.data(
      this.strapi.http.put<{ data: InvoiceSettings }>(
        this.url,
        { data },
        { params: SETTINGS_POPULATE }
      )
    );
  }

  /**
   * Tests the settings page's service config before it is saved. No key (empty field): Strapi uses the stored one,
   * but only for the stored address; a removed key (null) is tested as none.
   */
  checkImportService(draft: SettingsDraft): Promise<ImportServiceStatus> {
    return this.strapi.data(
      this.strapi.http.post<{ data: ImportServiceStatus }>(`${this.url}/service-check`, {
        url: draft.importServiceUrl?.trim() || null,
        key: draft.importServiceKey === null ? null : draft.importServiceKey?.trim() || undefined,
        provider: draft.importServiceProvider || null,
      })
    );
  }

  /** A test mail to these addresses (comma separated). */
  testMail(to: string): Promise<MailResult> {
    return this.strapi.data(
      this.strapi.http.post<{ data: MailResult }>(`${this.url}/mail-test`, { to })
    );
  }
}
