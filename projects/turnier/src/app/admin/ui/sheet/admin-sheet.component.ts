import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import { ScrollLockService } from '@hvtdp/ui/scroll-lock/scroll-lock.service';

/**
 * Dialog of the admin: a bottom sheet on phones (design: "Live-Erfassung Spielerwahl"), centered from lg on.
 * Render it with `@if`; it closes on Escape, the scrim and the close button (`closed`). Focus moves to the
 * element marked `data-autofocus`, else to the panel.
 */
@Component({
  selector: 'app-admin-sheet',
  templateUrl: './admin-sheet.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
})
export class AdminSheetComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  /** Material icon before the title. */
  readonly icon = input<string | null>(null);
  readonly iconColor = input<string | null>(null);
  readonly closed = output<void>();

  private panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private scrollLock = inject(ScrollLockService);

  constructor() {
    this.scrollLock.lock(this);
    inject(DestroyRef).onDestroy(() => this.scrollLock.unlock(this));
    afterNextRender(() => {
      const panel = this.panel().nativeElement;
      (panel.querySelector<HTMLElement>('[data-autofocus]') ?? panel).focus();
    });
  }
}
