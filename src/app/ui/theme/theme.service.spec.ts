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
    // The spec files share one browser: a leftover matchMedia stub breaks CDK's BreakpointObserver later on.
    vi.restoreAllMocks();
  });

  it('applies a saved choice', () => {
    localStorage.setItem('hvtdp-theme', 'dark');
    const service = TestBed.inject(ThemeService);
    expect(service.theme()).toBe('dark');
    expect(root.classList.contains('dark')).toBe(true);
  });

  it('toggles the theme and saves the choice', () => {
    localStorage.setItem('hvtdp-theme', 'light');
    const service = TestBed.inject(ThemeService);
    expect(root.classList.contains('dark')).toBe(false);

    service.toggle();
    expect(service.theme()).toBe('dark');
    expect(root.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('hvtdp-theme')).toBe('dark');

    service.toggle();
    expect(root.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('hvtdp-theme')).toBe('light');
  });

  describe('without a saved choice', () => {
    let systemChange: (event: { matches: boolean }) => void;

    beforeEach(() => {
      const systemDark = {
        matches: true,
        addEventListener: (_type: string, listener: typeof systemChange) =>
          (systemChange = listener),
      };
      vi.spyOn(window, 'matchMedia').mockReturnValue(systemDark as unknown as MediaQueryList);
    });

    it('follows the system setting live', () => {
      const service = TestBed.inject(ThemeService);
      expect(service.theme()).toBe('dark');
      expect(root.classList.contains('dark')).toBe(true);

      systemChange({ matches: false });
      expect(service.theme()).toBe('light');
      expect(root.classList.contains('dark')).toBe(false);
    });

    it('ignores the system setting once a choice is saved', () => {
      const service = TestBed.inject(ThemeService);
      service.toggle();
      expect(service.theme()).toBe('light');

      systemChange({ matches: true });
      expect(service.theme()).toBe('light');
      expect(root.classList.contains('dark')).toBe(false);
    });
  });

  it('sets the browser bar color', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
    try {
      localStorage.setItem('hvtdp-theme', 'light');
      TestBed.inject(ThemeService).toggle();
      expect(meta.content).toBe('#141a3f');
    } finally {
      meta.remove();
    }
  });
});
