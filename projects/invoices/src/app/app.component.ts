import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { ToastHostComponent } from '@hvtdp/ui/toast/toast-host.component';
import { BrandService } from './shared/brand.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, ToastHostComponent],
})
export class AppComponent {
  // Applies the last look (Einstellungen → Darstellung) before the login page shows.
  private brand = inject(BrandService);
}
