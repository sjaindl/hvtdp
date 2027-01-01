import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

/** Same key as assets/js/theme-init.js, which applies the theme before the first paint. */
const THEME_KEY = 'hvtdp-theme';

/** Browser bar color (`<meta name="theme-color">`): pink-600, dark mode dark-surface (header). */
const THEME_COLORS: Record<Theme, string> = { light: '#e60076', dark: '#141a3f' };

/**
 * Light / dark mode (design: "Redesign / <Page> Dark" frames). Sets the `dark` class on <html>.
 * Without a saved choice the system setting applies and is followed live; the header toggle saves a choice.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private document = inject(DOCUMENT);
  private readonly systemDark = this.document.defaultView?.matchMedia?.(
    '(prefers-color-scheme: dark)'
  );

  /** `setBarColors` replaces them for an app with its own look (Rechnungen: Einstellungen → Darstellung). */
  private barColors = THEME_COLORS;

  readonly theme = signal<Theme>(
    ThemeService.readSaved() ?? (this.systemDark?.matches ? 'dark' : 'light')
  );

  constructor() {
    this.apply();
    this.systemDark?.addEventListener('change', (event) => {
      if (!ThemeService.readSaved()) {
        this.theme.set(event.matches ? 'dark' : 'light');
        this.apply();
      }
    });
  }

  toggle() {
    this.theme.set(this.theme() === 'dark' ? 'light' : 'dark');
    this.apply();
    try {
      localStorage.setItem(THEME_KEY, this.theme());
    } catch (error) {
      // Storage blocked (e.g. private mode): the choice applies to this page view only.
      console.warn('Theme: choice could not be saved.', error);
    }
  }

  /** Browser bar colors in place of the design system's; `{}` restores them. */
  setBarColors(colors: Partial<Record<Theme, string>>) {
    this.barColors = { ...THEME_COLORS, ...colors };
    this.apply();
  }

  private apply() {
    this.document.documentElement.classList.toggle('dark', this.theme() === 'dark');
    this.document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', this.barColors[this.theme()]);
  }

  private static readSaved(): Theme | null {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved === 'dark' || saved === 'light' ? saved : null;
    } catch (error) {
      console.warn('Theme: saved choice not readable, using the system setting.', error);
      return null;
    }
  }
}
