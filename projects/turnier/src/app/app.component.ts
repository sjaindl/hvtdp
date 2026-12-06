import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { ToastHostComponent } from '@hvtdp/ui/toast/toast-host.component';
import { FooterComponent } from './layout/footer/footer.component';
import { HeaderComponent } from './layout/header/header.component';
import { SiteBarComponent } from './layout/site-bar/site-bar.component';
import { ShareSheetComponent } from './ui/share-sheet/share-sheet.component';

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
export class AppComponent {}
