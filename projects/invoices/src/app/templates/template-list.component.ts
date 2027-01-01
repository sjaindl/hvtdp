import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { InvoiceApiService } from '../shared/invoice-api.service';
import { InvoiceTemplate, TEMPLATE_KINDS } from '../shared/invoice.model';

/**
 * The invoice templates: Word files (uploaded here or by the Strapi repo's setup.js) and the designer's HTML
 * templates. One is active — new invoices are issued with it, issued ones keep theirs. A Word template opens in the
 * designer as a new HTML template.
 */
@Component({
  selector: 'app-template-list',
  templateUrl: './template-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, EmptyStateComponent],
})
export class TemplateListComponent {
  private api = inject(InvoiceApiService);
  private toast = inject(ToastService);

  readonly kinds = TEMPLATE_KINDS;
  readonly templates = signal<InvoiceTemplate[] | null>(null);
  readonly failed = signal(false);
  readonly uploading = signal(false);

  constructor() {
    void this.load();
  }

  async load() {
    this.failed.set(false);
    try {
      this.templates.set(await this.api.templates());
    } catch {
      this.failed.set(true);
    }
  }

  async activate(template: InvoiceTemplate) {
    try {
      await this.api.activateTemplate(template.documentId);
      this.toast.show(`„${template.name}“ ist jetzt die aktive Vorlage`);
      await this.load();
    } catch (error) {
      this.toast.showError('Aktivieren fehlgeschlagen', error);
    }
  }

  async remove(template: InvoiceTemplate) {
    if (!confirm(`Vorlage „${template.name}“ löschen?`)) return;
    try {
      await this.api.removeTemplate(template.documentId);
      this.toast.show('Vorlage gelöscht');
      await this.load();
    } catch (error) {
      this.toast.showError('Löschen fehlgeschlagen', error);
    }
  }

  async upload(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.uploading.set(true);
    try {
      const template = await this.api.uploadTemplate(file, file.name.replace(/\.docx$/i, ''));
      this.toast.show(`„${template.name}“ hochgeladen – aktivieren, um damit auszustellen`);
      await this.load();
    } catch (error) {
      this.toast.showError('Hochladen fehlgeschlagen', error);
    } finally {
      this.uploading.set(false);
    }
  }
}
