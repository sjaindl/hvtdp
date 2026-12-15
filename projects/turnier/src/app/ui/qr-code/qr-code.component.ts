import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { encode } from 'uqr';

/**
 * QR code of a link as an SVG (generated in the browser, no service involved). Always dark modules on white,
 * also in dark mode, so phones can scan it from a TV or projector.
 */
@Component({
  selector: 'app-qr-code',
  templateUrl: './qr-code.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block rounded-xl bg-white p-2.5 dark:bg-white' },
})
export class QrCodeComponent {
  readonly url = input.required<string>();
  /** Accessible name, e.g. "QR-Code zum Turnier". */
  readonly label = input('QR-Code zu dieser Seite');

  readonly code = computed(() => {
    const { size, data } = encode(this.url(), { ecc: 'M', border: 0 });
    let path = '';
    data.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark) path += `M${x} ${y}h1v1h-1z`;
      })
    );
    return { size, path };
  });
}
