import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { ToastHostComponent } from '@hvtdp/ui/toast/toast-host.component';
import { BrandService } from './shared/brand.service';
import { SettingsApiService } from './shared/settings-api.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, ToastHostComponent],
})
export class AppComponent {
  /**
   * Applies the last look (Einstellungen → Darstellung) at once, then the stored one from the public brand route, so
   * the login page shows it too and a change made elsewhere shows after a reload.
   */
  constructor() {
    const settingsApi = inject(SettingsApiService);
    inject(BrandService)
      .load(() => settingsApi.brand())
      // The cached look stays.
      .catch((error) => console.warn('Brand: look could not be loaded.', error));
  }
}
