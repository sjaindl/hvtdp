import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { EmptyStateComponent } from '@hvtdp/ui/empty-state/empty-state.component';
import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { TemplateApiService } from '../shared/template-api.service';
import { InvoiceTemplate, TEMPLATE_KINDS } from '../shared/template.model';

/** Marks the list's view transition, see `html.vt-reorder` in styles.css. */
const REORDER_CLASS = 'vt-reorder';

/**
 * The invoice templates: Word files (uploaded here or by the Strapi repo's setup.js) and the designer's HTML
 * templates. One is active — new invoices are issued with it, issued ones keep theirs. A Word template opens in the
 * designer as a new HTML template. Activating one reorders the list with a view transition (the rows slide to their
 * places, styles.css `vt-reorder`).
 */
@Component({
  selector: 'app-template-list',
  templateUrl: './template-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, EmptyStateComponent],
})
export class TemplateListComponent {
  private templateApi = inject(TemplateApiService);
  private toast = inject(ToastService);
  private changes = inject(ChangeDetectorRef);

  readonly kinds = TEMPLATE_KINDS;
  readonly templates = signal<InvoiceTemplate[] | null>(null);
  readonly failed = signal(false);
  readonly uploading = signal(false);
  /** The rows whose content changes in the running reorder (their old content fades out before the new fades in). */
  readonly swapping = signal<string[]>([]);

  constructor() {
    void this.load();
  }

  async load() {
    this.failed.set(false);
    try {
      this.templates.set(await this.templateApi.list());
    } catch {
      this.failed.set(true);
    }
  }

  async activate(template: InvoiceTemplate) {
    try {
      await this.templateApi.activate(template.documentId);
      const templates = await this.templateApi.list();
      // The newly and the previously active template swap badge and buttons.
      const previous = this.templates()?.find((row) => row.active)?.documentId;
      const swapping = [template.documentId, ...(previous ? [previous] : [])];
      await this.reorder(swapping, () => this.templates.set(templates));
      this.toast.show(`„${template.name}“ ist jetzt die aktive Vorlage`);
    } catch (error) {
      this.toast.showError('Aktivieren fehlgeschlagen', error);
    }
  }

  async remove(template: InvoiceTemplate) {
    if (!confirm(`Vorlage „${template.name}“ löschen?`)) return;
    try {
      await this.templateApi.remove(template.documentId);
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
      const template = await this.templateApi.upload(file, file.name.replace(/\.docx$/i, ''));
      this.toast.show(`„${template.name}“ hochgeladen – aktivieren, um damit auszustellen`);
      await this.load();
    } catch (error) {
      this.toast.showError('Hochladen fehlgeschlagen', error);
    } finally {
      this.uploading.set(false);
    }
  }

  /**
   * Runs `update` as a view transition: every row (own `view-transition-name`) slides from its old place to its new;
   * the `swapping` rows (`view-transition-class: swap`) change their content on the way.
   */
  private async reorder(swapping: string[], update: () => void) {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reducedMotion) {
      update();
      return;
    }
    const root = document.documentElement;
    root.classList.add(REORDER_CLASS);
    // In the DOM before the browser snapshots the old state, and again (unchanged) in the new one.
    this.swapping.set(swapping);
    this.changes.detectChanges();
    const transition = document.startViewTransition(() => {
      update();
      this.changes.detectChanges();
    });
    await transition.finished.finally(() => {
      root.classList.remove(REORDER_CLASS);
      this.swapping.set([]);
    });
  }
}
