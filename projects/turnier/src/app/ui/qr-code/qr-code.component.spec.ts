import { TestBed } from '@angular/core/testing';

import { QrCodeComponent } from './qr-code.component';

describe('QrCodeComponent', () => {
  it('draws the code of the link as an SVG path', async () => {
    const fixture = TestBed.createComponent(QrCodeComponent);
    fixture.componentRef.setInput('url', 'https://spielplan.hvtdpstainz.at/#/hallenturnier-2027');
    await fixture.whenStable();

    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg')!;
    const [, , width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number);
    expect(width).toBe(height);
    expect(width).toBeGreaterThanOrEqual(21);
    expect(svg.querySelector('path')!.getAttribute('d')).toMatch(/^M0 0h1v1h-1z/);
    expect(svg.getAttribute('aria-label')).toBe('QR-Code zu dieser Seite');
  });
});
