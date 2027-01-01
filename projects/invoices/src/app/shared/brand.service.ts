import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

import { BRANDS, BrandColor, brandColors } from './brand';
import { BrandSettings } from './settings.model';

/** The last applied look, so the login page and the first paint after a reload show it too. */
const BRAND_KEY = 'hvtdp-invoices-brand';
const COLORS: BrandColor[] = ['primary', 'header', 'glow'];

/**
 * Applies the look of the settings (Einstellungen → Darstellung) to the whole app: `--brand-<color>` on <html> and
 * `data-brand-<color>` for each color that differs from Pink's, which switches styles.css to the shades derived from
 * it. Pink without overrides sets nothing, so the design system's own colors stay.
 */
@Injectable({ providedIn: 'root' })
export class BrandService {
  private document = inject(DOCUMENT);

  constructor() {
    const saved = BrandService.readSaved();
    if (saved) this.show(saved);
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
    const root = this.document.documentElement;
    const colors = brandColors(settings);
    for (const color of COLORS) {
      const own = colors[color] !== BRANDS.pink[color];
      root.toggleAttribute(`data-brand-${color}`, own);
      if (own) root.style.setProperty(`--brand-${color}`, colors[color]);
      else root.style.removeProperty(`--brand-${color}`);
    }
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
