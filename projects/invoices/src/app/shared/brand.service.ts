import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

import { ThemeService } from '@hvtdp/ui/theme/theme.service';
import { BRANDS, BRAND_COLORS, brandColors, mixHex } from './brand';
import { BrandSettings } from './settings.model';

/** The last applied look, so the login page and the first paint after a reload show it too. */
const BRAND_KEY = 'hvtdp-invoices-brand';

/**
 * Applies the look of the settings (Einstellungen → Darstellung) to the whole app: `--brand-<color>` on <html> and
 * `data-brand-<color>` for each color that differs from Pink's, which switches styles.css to the shades derived from
 * it, and the browser bar's color. Pink without overrides sets nothing, so the design system's own colors stay.
 */
@Injectable({ providedIn: 'root' })
export class BrandService {
  private document = inject(DOCUMENT);
  private theme = inject(ThemeService);
  /** Looks shown in this page view (login, settings page); a slower `load` doesn't overwrite them. */
  private changes = 0;

  constructor() {
    const saved = BrandService.readSaved();
    if (saved) this.paint(saved);
  }

  /** Reads and applies the stored look, unless a newer one was shown meanwhile (or already, e.g. by the login). */
  async load(read: () => Promise<Partial<BrandSettings>>) {
    if (this.changes) return;
    const settings = await read();
    if (!this.changes) this.apply(settings);
  }

  /** Applies the look and keeps it for the next visit. */
  apply(settings: Partial<BrandSettings>) {
    this.show(settings);
    try {
      const { brand, brandPrimary, brandHeader, brandGlow } = settings;
      localStorage.setItem(
        BRAND_KEY,
        JSON.stringify({ brand, brandPrimary, brandHeader, brandGlow })
      );
    } catch (error) {
      // Storage blocked (e.g. private mode): the look applies to this page view only.
      console.warn('Brand: look could not be saved.', error);
    }
  }

  /** Applies the look without keeping it (the settings page's preview). */
  show(settings: Partial<BrandSettings>) {
    this.changes++;
    this.paint(settings);
  }

  private paint(settings: Partial<BrandSettings>) {
    const root = this.document.documentElement;
    const colors = brandColors(settings);
    const own = (color: keyof typeof colors) => colors[color] !== BRANDS.pink[color];
    for (const color of BRAND_COLORS) {
      root.toggleAttribute(`data-brand-${color}`, own(color));
      if (own(color)) root.style.setProperty(`--brand-${color}`, colors[color]);
      else root.style.removeProperty(`--brand-${color}`);
    }
    // Like the design system's: the primary color, in dark mode the header's surface (styles.css, in sRGB here).
    this.theme.setBarColors({
      ...(own('primary') && { light: colors.primary }),
      ...(own('header') && { dark: mixHex(colors.header, '#0b0c12', 0.45) }),
    });
  }

  private static readSaved(): Partial<BrandSettings> | null {
    try {
      const saved = JSON.parse(localStorage.getItem(BRAND_KEY) ?? 'null');
      return saved && typeof saved === 'object' ? saved : null;
    } catch (error) {
      console.warn('Brand: saved look not readable, using Pink.', error);
      return null;
    }
  }
}
