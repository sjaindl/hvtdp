import { Brand, BrandSettings } from './settings.model';

export type BrandColor = 'primary' | 'header' | 'glow';

/** The three base colors of a style, as "#rrggbb". */
export type BrandColors = Record<BrandColor, string>;

/**
 * The app's styles (Einstellungen → Darstellung). `primary` replaces the pink (buttons, active chips, links), `header`
 * the navy (header band, page background), `glow` the blue glow in the header band; styles.css derives the lighter and
 * darker shades and dark mode from them. Pink's are the design system's own, which it keeps unchanged.
 */
export const BRANDS: Record<Brand, { label: string } & BrandColors> = {
  pink: { label: 'Pink', primary: '#e60076', header: '#000080', glow: '#155dfc' },
  blau: { label: 'Blau', primary: '#2563eb', header: '#0f172a', glow: '#0ea5e9' },
  neutral: { label: 'Neutral', primary: '#475569', header: '#111827', glow: '#64748b' },
};

/** The settings' fields of the three colors. */
export const BRAND_FIELDS: Record<BrandColor, Exclude<keyof BrandSettings, 'brand'>> = {
  primary: 'brandPrimary',
  header: 'brandHeader',
  glow: 'brandGlow',
};

/** The base colors, in the order the settings page shows them. */
export const BRAND_COLORS = Object.keys(BRAND_FIELDS) as BrandColor[];

const HEX = /^#[0-9a-f]{6}$/i;

/** Whether the value is a color as "#rrggbb" (the only form the settings store). */
export const isHexColor = (value: string) => HEX.test(value);

/** The style of the settings (Pink without one). */
export const brandOf = (settings: Partial<BrandSettings>): Brand =>
  settings.brand && settings.brand in BRANDS ? settings.brand : 'pink';

/** The colors in effect: an override beats the style's own. */
export function brandColors(settings: Partial<BrandSettings>): BrandColors {
  const style = BRANDS[brandOf(settings)];
  const color = (key: BrandColor) => {
    const override = settings[BRAND_FIELDS[key]];
    return override && isHexColor(override) ? override.toLowerCase() : style[key];
  };
  return Object.fromEntries(BRAND_COLORS.map((key) => [key, color(key)])) as BrandColors;
}

/** `weight` (0–1) of "#rrggbb" `a`, the rest `b`, mixed in sRGB. */
export function mixHex(a: string, b: string, weight: number) {
  const channel = (hex: string, index: number) => parseInt(hex.slice(index, index + 2), 16);
  return `#${[1, 3, 5]
    .map((index) =>
      Math.round(channel(a, index) * weight + channel(b, index) * (1 - weight))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
}

/** WCAG contrast ratio of "#rrggbb" against white (1–21); white text needs 4.5. */
export function contrastWithWhite(hex: string) {
  const channel = (index: number) => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return 1.05 / (luminance + 0.05);
}
