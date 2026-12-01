import { Directive, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';

const MAX_TILT_DEG = 6;

/**
 * Tilts a card toward the mouse pointer: sets `--tilt-x`/`--tilt-y` (rotation) and
 * `--glare-x`/`--glare-y` (light spot) on the host, which the `card-tilt` utility turns into a 3D
 * rotation and a glare. Touch and pen are ignored; the utility itself is off on coarse pointers and
 * for reduced motion. Listeners are plain DOM listeners, so moving the mouse runs no change detection.
 */
@Directive({
  selector: '[appTilt]',
  standalone: true,
})
export class TiltDirective implements OnInit, OnDestroy {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  private rect?: DOMRect;
  private frame = 0;

  private readonly onEnter = () => {
    // Measured once per hover: the tilted card's own box would feed back into the angles.
    this.rect = this.host.nativeElement.getBoundingClientRect();
  };

  private readonly onMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') {
      return;
    }
    const { clientX, clientY } = event;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.tilt(clientX, clientY));
  };

  private readonly onLeave = () => {
    cancelAnimationFrame(this.frame);
    this.rect = undefined;
    const style = this.host.nativeElement.style;
    for (const name of ['--tilt-x', '--tilt-y', '--glare-x', '--glare-y']) {
      style.removeProperty(name);
    }
  };

  ngOnInit() {
    const host = this.host.nativeElement;
    host.addEventListener('pointerenter', this.onEnter);
    host.addEventListener('pointermove', this.onMove);
    host.addEventListener('pointerleave', this.onLeave);
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.frame);
    const host = this.host.nativeElement;
    host.removeEventListener('pointerenter', this.onEnter);
    host.removeEventListener('pointermove', this.onMove);
    host.removeEventListener('pointerleave', this.onLeave);
  }

  private tilt(clientX: number, clientY: number) {
    const rect = (this.rect ??= this.host.nativeElement.getBoundingClientRect());
    if (!rect.width || !rect.height) {
      return;
    }
    const x = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
    const y = Math.min(Math.max((clientY - rect.top) / rect.height, 0), 1);
    const style = this.host.nativeElement.style;
    // The edge under the pointer dips away from the viewer.
    style.setProperty('--tilt-x', `${((0.5 - y) * 2 * MAX_TILT_DEG).toFixed(2)}deg`);
    style.setProperty('--tilt-y', `${((x - 0.5) * 2 * MAX_TILT_DEG).toFixed(2)}deg`);
    style.setProperty('--glare-x', `${(x * 100).toFixed(1)}%`);
    style.setProperty('--glare-y', `${(y * 100).toFixed(1)}%`);
  }
}
