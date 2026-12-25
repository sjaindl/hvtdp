import { DOCUMENT } from '@angular/common';
import { inject, signal } from '@angular/core';
import { CdkDragEnd, CdkDragMove } from '@angular/cdk/drag-drop';

/** Auto-scroll zone at the window's edges and the scroll step per frame at the very edge (px). */
const EDGE = 64;
const MAX_SPEED = 16;

/**
 * Swapping two items by drag & drop or by tapping both (draw lots, KO slots). The items are `cdkDrag` elements
 * carrying their key in `data-<attribute>`; the drop target is the element of that kind below the pointer. The
 * dragged item snaps back on drop: the change comes with the reloaded snapshot. `compatible` limits which items
 * can be swapped with each other (e.g. KO slots of the same round). Near the top or bottom edge of the window a drag
 * scrolls the page (free dragging doesn't), so items far apart can be swapped too. Build it in an injection context.
 */
export class SwapDrag {
  /** First item picked for a tap swap. */
  readonly picked = signal<string | null>(null);
  /** Item being dragged and the item under the pointer (dropping there swaps the two). */
  readonly dragging = signal<string | null>(null);
  readonly dropTarget = signal<string | null>(null);
  /** The click that ends a drag must not pick the item for a tap swap. */
  private dragged = false;
  /** Last pointer position of the running drag and the pending auto-scroll frame. */
  private pointer: { x: number; y: number } | null = null;
  private scrollFrame = 0;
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
    this.pointer = event.pointerPosition;
    this.dropTarget.set(this.keyAt(event.pointerPosition, key));
    this.autoScroll(key);
  }

  /** Scrolls the page while the pointer is within `EDGE` px of the window's top or bottom, faster closer to it. */
  private autoScroll(key: string) {
    const view = this.document.defaultView;
    if (!view || this.scrollFrame) return;
    this.scrollFrame = view.requestAnimationFrame(() => {
      this.scrollFrame = 0;
      const pointer = this.pointer;
      if (!pointer || this.dragging() !== key) return;
      const depth = Math.max(EDGE - pointer.y, pointer.y - (view.innerHeight - EDGE), 0);
      if (!depth) return;
      const before = view.scrollY;
      view.scrollBy(
        0,
        Math.sign(pointer.y - EDGE) * Math.ceil((Math.min(depth, EDGE) / EDGE) * MAX_SPEED)
      );
      if (view.scrollY === before) return;
      this.dropTarget.set(this.keyAt(pointer, key));
      this.autoScroll(key);
    });
  }

  async ended(key: string, event: CdkDragEnd) {
    const target = this.keyAt(event.dropPoint, key);
    this.pointer = null;
    if (this.scrollFrame) this.document.defaultView?.cancelAnimationFrame(this.scrollFrame);
    this.scrollFrame = 0;
    event.source.reset();
    this.dragging.set(null);
    this.dropTarget.set(null);
    this.dragged = true;
    setTimeout(() => (this.dragged = false));
    if (target) await this.swap(key, target);
  }
}
