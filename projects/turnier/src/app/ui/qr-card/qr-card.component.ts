import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { QrCodeComponent } from '../qr-code/qr-code.component';
import { ShareService } from '../share-sheet/share.service';

/**
 * QR code of the current page with its address and a share button (design: "TP/QRCard", "TP/QRCard/OnDark"),
 * for the TV or projector at the venue. `hero` is the variant on the navy page header.
 */
@Component({
  selector: 'app-qr-card',
  templateUrl: './qr-card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [QrCodeComponent],
})
export class QrCardComponent {
  readonly share = inject(ShareService);
  readonly variant = input<'card' | 'hero'>('card');
  readonly title = input('Live am Handy mitverfolgen');
  readonly hint = input<string | null>(null);
}
