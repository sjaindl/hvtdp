import { TemplatePage } from '../shared/template.model';

type PageNumber = Exclude<keyof TemplatePage, 'font'>;

/** Mirrors `DEFAULT_PAGE` of the Strapi repo's html-template.js. */
export const DEFAULT_PAGE: TemplatePage = {
  top: 20,
  right: 20,
  bottom: 20,
  left: 25,
  footer: 15,
  font: 'sans',
  size: 10,
};

/** The limits Strapi prints with (`pageSetup` in html-template.js): margins and footer in mm, size in pt. */
export const PAGE_LIMITS: Record<PageNumber, { min: number; max: number }> = {
  top: { min: 5, max: 60 },
  right: { min: 5, max: 60 },
  bottom: { min: 5, max: 60 },
  left: { min: 5, max: 60 },
  footer: { min: 0, max: 60 },
  size: { min: 7, max: 16 },
};

/** The page setup within `PAGE_LIMITS`; an empty or invalid field gets its default. */
export function clampPage(page: TemplatePage): TemplatePage {
  const clamped = { ...page };
  for (const [key, { min, max }] of Object.entries(PAGE_LIMITS) as [
    PageNumber,
    { min: number; max: number },
  ][]) {
    const value = page[key] as number | null;
    clamped[key] =
      value === null || Number.isNaN(Number(value))
        ? DEFAULT_PAGE[key]
        : Math.min(max, Math.max(min, Number(value)));
  }
  return clamped;
}
