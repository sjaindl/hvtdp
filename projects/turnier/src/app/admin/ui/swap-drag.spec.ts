import { CdkDragMove } from '@angular/cdk/drag-drop';
import { TestBed } from '@angular/core/testing';

import { SwapDrag } from './swap-drag';

describe('SwapDrag', () => {
  let frames: FrameRequestCallback[];

  function create() {
    frames = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(document, 'elementsFromPoint').mockReturnValue([]);
    return TestBed.runInInjectionContext(
      () =>
        new SwapDrag(
          'item',
          () => true,
          () => Promise.resolve()
        )
    );
  }

  const move = (drag: SwapDrag, y: number) =>
    drag.moved('a', { pointerPosition: { x: 10, y } } as CdkDragMove);

  it('scrolls the page while the pointer is near the bottom edge', () => {
    const drag = create();
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    drag.started('a');
    move(drag, window.innerHeight - 4);
    frames.shift()!(0);
    expect(scroll).toHaveBeenCalledWith(0, expect.any(Number));
    expect(scroll.mock.calls[0][1] as number).toBeGreaterThan(0);
  });

  it('scrolls up near the top edge and not in the middle', () => {
    const drag = create();
    const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    drag.started('a');
    move(drag, window.innerHeight / 2);
    frames.shift()!(0);
    expect(scroll).not.toHaveBeenCalled();
    move(drag, 4);
    frames.shift()!(0);
    expect(scroll.mock.calls[0][1] as number).toBeLessThan(0);
  });
});
