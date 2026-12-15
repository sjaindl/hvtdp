import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

import { ToastService } from '@hvtdp/ui/toast/toast.service';

/**
 * Sharing the current page: the link of the page (with tournament and tab, also the target of the QR codes),
 * the system share dialog where the browser has one, copying the link, and the "Turnier teilen" sheet.
 */
@Injectable({ providedIn: 'root' })
export class ShareService {
  private document = inject(DOCUMENT);
  private toast = inject(ToastService);

  /** Full link of the current page. */
  readonly url = signal(this.document.location.href);
  /** Short form for display: "spielplan.hvtdpstainz.at". */
  readonly host = this.document.location.host;
  readonly sheetOpen = signal(false);
  readonly canShare = typeof this.document.defaultView?.navigator.share === 'function';

  constructor() {
    inject(Router)
      .events.pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => this.url.set(this.document.location.href));
  }

  openSheet() {
    this.sheetOpen.set(true);
  }

  closeSheet() {
    this.sheetOpen.set(false);
  }

  /** System share dialog; without one the link is copied. */
  async share() {
    if (!this.canShare) {
      await this.copy();
      return;
    }
    try {
      await this.document.defaultView!.navigator.share({
        title: this.document.title,
        url: this.url(),
      });
    } catch (error) {
      if ((error as DOMException)?.name !== 'AbortError') await this.copy();
    }
  }

  async copy() {
    try {
      await this.document.defaultView!.navigator.clipboard.writeText(this.url());
      this.toast.show('Link kopiert');
    } catch (error) {
      this.toast.showError('Der Link konnte nicht kopiert werden.', error);
    }
  }
}
