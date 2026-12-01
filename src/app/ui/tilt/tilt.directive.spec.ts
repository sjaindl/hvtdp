import { Component, ChangeDetectionStrategy } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TiltDirective } from './tilt.directive';

@Component({
  standalone: true,
  imports: [TiltDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div
    appTilt
    style="position: fixed; left: 0; top: 0; width: 200px; height: 100px"
  ></div>`,
})
class HostComponent {}

describe('TiltDirective', () => {
  let fixture: ComponentFixture<HostComponent>;
  const card = () => fixture.nativeElement.querySelector('[appTilt]') as HTMLElement;
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const pointer = (type: string, pointerType: string, clientX = 0, clientY = 0) =>
    card().dispatchEvent(new PointerEvent(type, { pointerType, clientX, clientY }));

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => fixture.nativeElement.remove());

  it('tilts toward the mouse and moves the glare', async () => {
    pointer('pointerenter', 'mouse');
    pointer('pointermove', 'mouse', 200, 0); // top right corner
    await nextFrame();

    expect(card().style.getPropertyValue('--tilt-x')).toBe('6.00deg');
    expect(card().style.getPropertyValue('--tilt-y')).toBe('6.00deg');
    expect(card().style.getPropertyValue('--glare-x')).toBe('100.0%');
    expect(card().style.getPropertyValue('--glare-y')).toBe('0.0%');
  });

  it('resets when the mouse leaves', async () => {
    pointer('pointerenter', 'mouse');
    pointer('pointermove', 'mouse', 50, 75);
    await nextFrame();
    pointer('pointerleave', 'mouse');

    expect(card().style.getPropertyValue('--tilt-x')).toBe('');
    expect(card().style.getPropertyValue('--glare-x')).toBe('');
  });

  it('ignores touch', async () => {
    pointer('pointerenter', 'touch');
    pointer('pointermove', 'touch', 200, 0);
    await nextFrame();

    expect(card().style.getPropertyValue('--tilt-x')).toBe('');
  });
});
