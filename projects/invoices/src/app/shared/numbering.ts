import { NumberReset } from './settings.model';

/**
 * The number scheme's rules for the settings page's preview, as Strapi applies them when issuing
 * (`src/utils/invoice/numbering.js` in hvtdp-strapi-invoices): text with `{JJJJ}` / `{JJ}`, `{MM}`, `{TT}` and one
 * counter `{N…}`; the counter starts again per day, month, year or never.
 */

type Unit = 'year' | 'month' | 'day' | 'counter';
type Part = { text: string } | { token: string; unit: Unit; width: number };

export interface NumberScheme {
  numberPattern: string;
  numberReset: NumberReset;
  fileNamePattern: string | null;
}

export interface NumberValues {
  year: number;
  month: number;
  day: number;
  counter: number;
}

const TOKEN = /\{(JJJJ|JJ|MM|TT|N+)\}/g;
const UNIT: Record<string, Unit> = { JJJJ: 'year', JJ: 'year', MM: 'month', TT: 'day' };
/** The date parts that stay fixed while the counter runs. */
const RESET_UNITS: Record<NumberReset, Unit[]> = {
  daily: ['year', 'month', 'day'],
  monthly: ['year', 'month'],
  yearly: ['year'],
  never: [],
};
export const RESETS = Object.keys(RESET_UNITS) as NumberReset[];
export const RESET_OPTIONS: Record<NumberReset, string> = {
  daily: 'Jeden Tag',
  monthly: 'Jeden Monat',
  yearly: 'Jedes Jahr',
  never: 'Nie (fortlaufend)',
};
export const PLACEHOLDERS = [
  { token: '{JJJJ}', label: 'Jahr' },
  { token: '{JJ}', label: 'Jahr (2-stellig)' },
  { token: '{MM}', label: 'Monat' },
  { token: '{TT}', label: 'Tag' },
  { token: '{NN}', label: 'Zähler' },
];
const MAX_COUNTER = 6;
const NUMBER_TEXT = /^[\p{L}\d\-/._]*$/u;
const FILE_TEXT = /^[\p{L}\d\-._ ]*$/u;

const isText = (part: Part): part is { text: string } => 'text' in part;

function partsOf(pattern: string | null): Part[] {
  const source = pattern ?? '';
  const parts: Part[] = [];
  let last = 0;
  for (const match of source.matchAll(TOKEN)) {
    if (match.index > last) parts.push({ text: source.slice(last, match.index) });
    const token = match[1];
    const width = token.startsWith('N') ? token.length : token === 'JJJJ' ? 4 : 2;
    parts.push({ token, unit: UNIT[token] ?? 'counter', width });
    last = match.index + match[0].length;
  }
  if (last < source.length) parts.push({ text: source.slice(last) });
  return parts;
}

const unitsOf = (parts: Part[]) =>
  new Set(parts.flatMap((part) => (isText(part) ? [] : [part.unit])));

/** The resets the pattern allows: those whose date parts it contains. */
export function allowedResets(pattern: string | null) {
  const units = unitsOf(partsOf(pattern));
  return RESETS.filter((reset) => RESET_UNITS[reset].every((unit) => units.has(unit)));
}

function patternRefusal(
  pattern: string | null,
  label: string,
  allowedText: RegExp,
  textHint: string
) {
  if (!pattern?.trim()) return `${label}: bitte ein Muster eintragen.`;
  const parts = partsOf(pattern);
  const text = parts.map((part) => (isText(part) ? part.text : '')).join('');
  const unknown = /\{[^}]*\}?|\}/.exec(text);
  if (unknown)
    return `${label}: unbekannter Platzhalter ${unknown[0]}. Möglich sind {JJJJ}, {JJ}, {MM}, {TT} und {NN}, {NNN} ….`;
  if (!allowedText.test(text)) return `${label}: erlaubt sind Buchstaben, Ziffern und ${textHint}.`;
  const units = parts.flatMap((part) => (isText(part) ? [] : [part.unit]));
  if (units.filter((unit) => unit === 'counter').length !== 1)
    return `${label}: es braucht genau einen Zähler ({NN}, {NNN} …).`;
  if (new Set(units).size !== units.length)
    return `${label}: jeder Platzhalter darf nur einmal vorkommen.`;
  const counter = parts.findIndex((part) => !isText(part) && part.unit === 'counter');
  const counterPart = parts[counter] as { width: number };
  if (counterPart.width > MAX_COUNTER)
    return `${label}: der Zähler hat höchstens ${MAX_COUNTER} Stellen.`;
  // The counter grows past its digits: a digit right after it would make the number ambiguous.
  const next = parts[counter + 1];
  if (next && (!isText(next) || /^\d/.test(next.text)))
    return `${label}: nach dem Zähler muss ein Zeichen wie „-“ oder „/“ stehen.`;
  return null;
}

const RESET_LABELS: Record<NumberReset, string> = {
  daily: 'täglich',
  monthly: 'monatlich',
  yearly: 'jährlich',
  never: '',
};
const RESET_NEEDS: Record<NumberReset, string> = {
  daily: 'Jahr, Monat und Tag',
  monthly: 'Jahr und Monat',
  yearly: 'das Jahr',
  never: '',
};

/** The scheme as it is saved: the patterns trimmed, an empty file name pattern null. */
export function trimScheme({ numberPattern, numberReset, fileNamePattern }: NumberScheme) {
  return {
    numberPattern: numberPattern.trim(),
    numberReset,
    fileNamePattern: fileNamePattern?.trim() || null,
  };
}

/** Why the scheme can't number invoices once saved (trimmed), or null (Strapi refuses to save it then). */
export function schemeRefusal(scheme: NumberScheme) {
  const { numberPattern, numberReset, fileNamePattern } = trimScheme(scheme);
  const number = patternRefusal(numberPattern, 'Nummer', NUMBER_TEXT, '- / . _');
  if (number) return number;
  if (!RESETS.includes(numberReset)) return 'Bitte wählen, wann der Zähler neu beginnt.';
  if (!allowedResets(numberPattern).includes(numberReset)) {
    return `Ein ${RESET_LABELS[numberReset]} neu beginnender Zähler braucht ${RESET_NEEDS[numberReset]} in der Nummer.`;
  }
  if (!fileNamePattern) return null;
  const file = patternRefusal(fileNamePattern, 'Dateiname', FILE_TEXT, '- . _ und Leerzeichen');
  if (file) return file;
  const numberUnits = unitsOf(partsOf(numberPattern));
  const fileUnits = unitsOf(partsOf(fileNamePattern));
  if ([...fileUnits].some((unit) => !numberUnits.has(unit)))
    return 'Dateiname: nur Platzhalter, die auch die Nummer hat.';
  if (RESET_UNITS[numberReset].some((unit) => !fileUnits.has(unit)))
    return `Dateiname: es braucht ${RESET_NEEDS[numberReset]} wie die Nummer.`;
  return null;
}

/** The pattern filled with `values`. */
export function formatNumber(pattern: string, values: NumberValues) {
  return partsOf(pattern)
    .map((part) => {
      if (isText(part)) return part.text;
      const value = part.token === 'JJ' ? values.year % 100 : values[part.unit];
      return String(value).padStart(part.width, '0');
    })
    .join('');
}

/** Year, month and day of "2026-11-06" with `counter`. */
export function valuesOf(date: string, counter: number): NumberValues {
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  return { year, month, day, counter };
}

/** A number as a file name: anything unsafe in one becomes "_" ("RE-2024/17" → "RE-2024_17"). */
export const safeFileName = (number: string) => number.replace(/[^\p{L}\d.-]+/gu, '_');

/**
 * The PDF's name without extension for the number of `values`, as Strapi's `fileStem` names it: after
 * `fileNamePattern`, else the number itself made safe.
 */
export function fileStem(scheme: NumberScheme, values: NumberValues) {
  return scheme.fileNamePattern
    ? formatNumber(scheme.fileNamePattern, values)
    : safeFileName(formatNumber(scheme.numberPattern, values));
}
