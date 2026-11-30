import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  let root: HTMLElement;

  beforeEach(() => {
    localStorage.removeItem('hvtdp-theme');
    root = TestBed.inject(DOCUMENT).documentElement;
  });

  afterEach(() => {
    localStorage.removeItem('hvtdp-theme');
    root.classList.remove('dark');
  });

  it('applies a saved choice', () => {
    localStorage.setItem('hvtdp-theme', 'dark');
    const service = TestBed.inject(ThemeService);
    expect(service.theme()).toBe('dark');
    expect(root.classList.contains('dark')).toBeTrue();
  });

  it('toggles the theme and saves the choice', () => {
    localStorage.setItem('hvtdp-theme', 'light');
    const service = TestBed.inject(ThemeService);
    expect(root.classList.contains('dark')).toBeFalse();

    service.toggle();
    expect(service.theme()).toBe('dark');
    expect(root.classList.contains('dark')).toBeTrue();
    expect(localStorage.getItem('hvtdp-theme')).toBe('dark');

    service.toggle();
    expect(root.classList.contains('dark')).toBeFalse();
    expect(localStorage.getItem('hvtdp-theme')).toBe('light');
  });
});
