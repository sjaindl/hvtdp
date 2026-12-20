import { DOCUMENT } from '@angular/common';
import { inject, signal } from '@angular/core';
import { CdkDragEnd, CdkDragMove } from '@angular/cdk/drag-drop';

/**
 * Swapping two items by drag & drop or by tapping both (draw lots, KO slots). The items are `cdkDrag` elements
 * carrying their key in `data-<attribute>`; the drop target is the element of that kind below the pointer. The
 * dragged item snaps back on drop: the change comes with the reloaded snapshot. `compatible` limits which items
 * can be swapped with each other (e.g. KO slots of the same round). Build it in an injection context.
 */
export class SwapDrag {
  /** First item picked for a tap swap. */
  readonly picked = signal<string | null>(null);
  /** Item being dragged and the item under the pointer (dropping there swaps the two). */
  readonly dragging = signal<string | null>(null);
  readonly dropTarget = signal<string | null>(null);
  /** The click that ends a drag must not pick the item for a tap swap. */
  private dragged = false;
  private readonly document = inject(DOCUMENT);

  constructor(
    private readonly attribute: string,
    private readonly enabled: () => boolean,
    private readonly swap: (a: string, b: string) => Promise<unknown>,
    private readonly compatible: (a: string, b: string) => boolean = () => true
  ) {}

  async pick(key: string) {
    if (!this.enabled() || this.dragged) return;
    const first = this.picked();
    if (!first || first === key || !this.compatible(first, key)) {
      this.picked.set(first === key ? null : key);
      return;
    }
    this.picked.set(null);
    await this.swap(first, key);
  }

  /** The item below a point that the dragged one can be swapped with. */
  private keyAt(point: { x: number; y: number }, dragged: string) {
    const selector = `[data-${this.attribute}]`;
    return (
      this.document
        .elementsFromPoint(point.x, point.y)
        .map((element) =>
          element.closest<HTMLElement>(selector)?.getAttribute(`data-${this.attribute}`)
        )
        .find((key) => key && key !== dragged && this.compatible(dragged, key)) ?? null
    );
  }

  started(key: string) {
    this.picked.set(null);
    this.dragging.set(key);
  }

  moved(key: string, event: CdkDragMove) {
    this.dropTarget.set(this.keyAt(event.pointerPosition, key));
  }

  async ended(key: string, event: CdkDragEnd) {
    const target = this.keyAt(event.dropPoint, key);
    event.source.reset();
    this.dragging.set(null);
    this.dropTarget.set(null);
    this.dragged = true;
    setTimeout(() => (this.dragged = false));
    if (target) await this.swap(key, target);
  }
}
