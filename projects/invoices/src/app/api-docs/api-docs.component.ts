import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import { environment } from '@hvtdp/environment';
import type { SwaggerUi } from 'swagger-ui-dist/swagger-ui-es-bundle.js';
import { AuthService } from '../auth/auth.service';

/**
 * The API description (`GET /api/openapi.json` of the invoices Strapi) in Swagger UI, for other programs that import
 * invoices (`POST /api/invoices/import/direct` with an API token). Swagger UI is loaded only on this page; its CSS
 * is global (unencapsulated) because Swagger renders outside Angular's templates, it is scoped to `.swagger-ui`.
 */
@Component({
  selector: 'app-api-docs',
  templateUrl: './api-docs.component.html',
  styleUrl: './api-docs.component.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApiDocsComponent {
  private auth = inject(AuthService);
  private host = viewChild.required<ElementRef<HTMLElement>>('swagger');

  readonly specUrl = `${environment.invoicesCmsUrl}/api/openapi.json`;
  readonly serverUrl = `${environment.invoicesCmsUrl}/api`;
  readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
  readonly authorized = signal(false);
  private ui: SwaggerUi | null = null;

  constructor() {
    afterNextRender(() => void this.load());
  }

  private async load() {
    try {
      const { default: SwaggerUIBundle } = await import('swagger-ui-dist/swagger-ui-es-bundle.js');
      // Swagger reports a failed spec only in its own UI: check it is reachable first.
      const response = await fetch(this.specUrl);
      if (!response.ok) throw new Error(String(response.status));
      this.ui = SwaggerUIBundle({
        domNode: this.host().nativeElement,
        url: this.specUrl,
        docExpansion: 'list',
        defaultModelsExpandDepth: 0,
        onComplete: () => this.state.set('ready'),
      });
    } catch {
      this.state.set('failed');
    }
  }

  /** "Try it out" with this login's token instead of entering an API token. */
  useLogin() {
    const token = this.auth.token();
    if (!this.ui || !token) return;
    this.ui.preauthorizeApiKey('bearer', token);
    // Whether Swagger took it (it ignores a scheme the spec doesn't define).
    this.authorized.set(this.ui.authSelectors.authorized().has('bearer'));
  }
}
