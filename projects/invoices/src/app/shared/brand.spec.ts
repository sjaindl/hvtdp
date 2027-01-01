import { TestBed } from '@angular/core/testing';

import { BRANDS, brandColors, contrastWithWhite } from './brand';
import { BrandService } from './brand.service';

describe('brand', () => {
  it('takes the style colors unless one is overridden', () => {
    expect(brandColors({})).toEqual({
      primary: BRANDS.pink.primary,
      header: BRANDS.pink.header,
      glow: BRANDS.pink.glow,
    });
    expect(brandColors({ brand: 'blau', brandPrimary: '#ABCDEF', brandGlow: 'blue' })).toEqual({
      primary: '#abcdef',
      header: BRANDS.blau.header,
      glow: BRANDS.blau.glow,
    });
  });

  it('measures the contrast of white text', () => {
    expect(contrastWithWhite('#ffffff')).toBeCloseTo(1);
    expect(contrastWithWhite('#000000')).toBeCloseTo(21);
    expect(contrastWithWhite(BRANDS.pink.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrastWithWhite('#ffd6e7')).toBeLessThan(4.5);
  });
});

describe('BrandService', () => {
  const root = document.documentElement;
  let service: BrandService;

  beforeEach(() => {
    localStorage.removeItem('hvtdp-invoices-brand');
    service = TestBed.inject(BrandService);
  });

  afterEach(() => {
    service.show({});
    localStorage.removeItem('hvtdp-invoices-brand');
  });

  it('switches only the palettes whose color differs from Pink, and keeps the look', () => {
    service.apply({ brand: 'pink', brandGlow: '#22c55e' });
    expect(root.hasAttribute('data-brand-primary')).toBe(false);
    expect(root.hasAttribute('data-brand-glow')).toBe(true);
    expect(root.style.getPropertyValue('--brand-glow')).toBe('#22c55e');

    service.apply({ brand: 'blau' });
    for (const color of ['primary', 'header', 'glow']) {
      expect(root.hasAttribute(`data-brand-${color}`)).toBe(true);
    }
    expect(root.style.getPropertyValue('--brand-primary')).toBe(BRANDS.blau.primary);
    expect(JSON.parse(localStorage.getItem('hvtdp-invoices-brand')!).brand).toBe('blau');

    // Plain Pink sets nothing: the design system's own colors.
    service.show({ brand: 'pink' });
    expect(root.hasAttribute('data-brand-header')).toBe(false);
    expect(root.style.getPropertyValue('--brand-header')).toBe('');
  });
});
