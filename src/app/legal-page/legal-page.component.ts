import { Component, OnInit, inject, ChangeDetectionStrategy, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { Marked } from 'marked';
import { PageService } from '../services/page.service';
import { LegalPage } from '../shared/page';
import { ErrorUtil } from '../shared/utils/error.util';
import { EmptyStateComponent } from '../ui/empty-state/empty-state.component';

/** Placeholders like [[ZVR-Zahl]] stay visible until they are replaced in the admin. */
const PLACEHOLDER = /\[\[([^\]]+)\]\]/g;
const PLACEHOLDER_HTML =
  '<mark class="rounded-sm bg-amber-100 px-1 font-semibold text-amber-900" title="Noch zu ergänzen">$1</mark>';

/** Impressum and Datenschutzerklärung (`legal-page` in Strapi); the route passes the slug. */
@Component({
  selector: 'app-legal-page',
  templateUrl: './legal-page.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyStateComponent],
})
export class LegalPageComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private titleService = inject(Title);
  private metaTagService = inject(Meta);
  private pageService = inject(PageService);

  private readonly markdown = new Marked({ breaks: true, gfm: true });

  readonly page = signal<LegalPage | null>(null);
  readonly html = signal('');
  /** True while the text still contains placeholders. */
  readonly incomplete = signal(false);
  readonly loaded = signal(false);
  readonly failed = signal(false);
  readonly errorText = signal('');

  ngOnInit() {
    this.load();
  }

  load() {
    this.failed.set(false);
    this.pageService.getLegalPage(this.route.snapshot.data['slug'] ?? '').subscribe({
      next: (page) => {
        this.page.set(page);
        this.incomplete.set(!!page && PLACEHOLDER.test(page.content));
        PLACEHOLDER.lastIndex = 0;
        this.html.set(
          page
            ? (this.markdown.parse(page.content) as string).replace(PLACEHOLDER, PLACEHOLDER_HTML)
            : ''
        );
        this.loaded.set(true);
        if (page) {
          this.titleService.setTitle(`HV TDP Stainz: ${page.title}`);
          this.metaTagService.updateTag({
            name: 'description',
            content: `${page.title} des HV TDP Stainz`,
          });
        }
      },
      error: (error: unknown) => {
        this.loaded.set(true);
        this.failed.set(true);
        this.errorText.set(ErrorUtil.message(error));
      },
    });
  }
}
