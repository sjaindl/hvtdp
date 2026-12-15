import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  effect,
  inject,
  viewChild,
} from '@angular/core';

import { ScrollLockService } from '@hvtdp/ui/scroll-lock/scroll-lock.service';
import { QrCodeComponent } from '../qr-code/qr-code.component';
import { ShareService } from './share.service';

/** "Turnier teilen" (design: "Turnierplaner / Teilen"): QR code, link and copy/share buttons; a bottom sheet on phones. */
@Component({
  selector: 'app-share-sheet',
  templateUrl: './share-sheet.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [QrCodeComponent],
  host: { '(document:keydown.escape)': 'share.closeSheet()' },
})
export class ShareSheetComponent {
  readonly share = inject(ShareService);
  private scrollLock = inject(ScrollLockService);
  private closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  constructor() {
    effect(() => {
      if (this.share.sheetOpen()) this.scrollLock.lock(this);
      else this.scrollLock.unlock(this);
    });
    afterRenderEffect(() => this.closeButton()?.nativeElement.focus());
    inject(DestroyRef).onDestroy(() => this.scrollLock.unlock(this));
  }
}
