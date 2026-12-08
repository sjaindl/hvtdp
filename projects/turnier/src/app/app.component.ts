import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { ToastHostComponent } from '@hvtdp/ui/toast/toast-host.component';
import { FooterComponent } from './layout/footer/footer.component';
import { HeaderComponent } from './layout/header/header.component';
import { SiteBarComponent } from './layout/site-bar/site-bar.component';
import { ShareSheetComponent } from './ui/share-sheet/share-sheet.component';

/** The public pages get the site bar, header and footer; the admin (`/admin/…`) brings its own layout. */
@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    SiteBarComponent,
    HeaderComponent,
    FooterComponent,
    ShareSheetComponent,
    ToastHostComponent,
  ],
})
export class AppComponent {
  private router = inject(Router);

  readonly admin = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects.startsWith('/admin'))
    ),
    // Before the first navigation ends: from the hash, so the admin does not flash the public header.
    { initialValue: inject(DOCUMENT).location.hash.startsWith('#/admin') }
  );
}
