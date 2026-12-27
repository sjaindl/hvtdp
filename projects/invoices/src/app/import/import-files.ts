import { ImportInvoice } from '../shared/invoice.model';

/** Files the import reads: PDF and Word, also without extension (Strapi tells the format by the content). */
const SUPPORTED = /\.(pdf|docx?)$/i;
/** A dotted suffix with a letter: "Rechnung 2022.03" has no extension, it is part of the name. */
const HAS_EXTENSION = /\.(?=[a-z0-9]*[a-z])[a-z0-9]{1,5}$/i;

/** One invoice of a batch: the file to read first and its twins (same name, other format) to fall back on. */
export interface FileGroup {
  file: File;
  alternatives: File[];
}

const stem = (name: string) => name.replace(HAS_EXTENSION, '').trim().toLowerCase();
const isPdf = (file: File) => /\.pdf$/i.test(file.name);

/**
 * Groups a batch by file name without extension: an archive often holds the PDF and the Word file of the same
 * invoice. The PDF is read first (it is the document as sent); its twins only if it has no readable text.
 * Skipped: Word lock files ("~$…"), hidden files and other formats.
 */
export function groupFiles(files: File[]): { groups: FileGroup[]; skipped: File[] } {
  const skipped: File[] = [];
  const byStem = new Map<string, File[]>();
  for (const file of files) {
    const usable =
      !file.name.startsWith('~$') &&
      !file.name.startsWith('.') &&
      (SUPPORTED.test(file.name) || !HAS_EXTENSION.test(file.name));
    if (!usable) {
      skipped.push(file);
      continue;
    }
    const key = stem(file.name);
    byStem.set(key, [...(byStem.get(key) ?? []), file]);
  }
  const groups = [...byStem.values()].map((twins) => {
    const sorted = [...twins].sort((a, b) => Number(isPdf(b)) - Number(isPdf(a)));
    return { file: sorted[0], alternatives: sorted.slice(1) };
  });
  groups.sort((a, b) => a.file.name.localeCompare(b.file.name));
  return { groups, skipped };
}

/**
 * A free number when the printed one is taken: its trailing digits counted up, so it keeps its scheme
 * ("2022020001" → "2022020002"); without trailing digits "-2", "-3", … (as Strapi suggests them).
 */
export function freeNumber(number: string, taken: Iterable<string>) {
  const used = new Set(taken);
  const match = /^(.*?)(\d+)$/.exec(number);
  for (let i = 1; i < 10_000; i++) {
    const candidate = match
      ? `${match[1]}${String(Number(match[2]) + i).padStart(match[2].length, '0')}`
      : `${number}-${i + 1}`;
    if (!used.has(candidate)) return candidate;
  }
  return number;
}

/**
 * Numbers must be unique, also within one batch (the archive has invoices with the same printed number): a later
 * invoice with a number already used in the batch, or in `taken` (e.g. imported before), gets the next free one.
 * Returns the changed numbers.
 */
export function uniqueNumbers(
  invoices: ImportInvoice[],
  taken: Iterable<string> = []
): Map<ImportInvoice, string> {
  const used = new Set([...taken].map((number) => number.trim()));
  const changed = new Map<ImportInvoice, string>();
  for (const invoice of invoices) {
    const number = invoice.number.trim();
    if (!number) continue;
    if (used.has(number)) {
      invoice.number = freeNumber(number, used);
      changed.set(invoice, number);
    }
    used.add(invoice.number.trim());
  }
  return changed;
}

/** What still keeps a reviewed invoice from being imported. */
export function problems(invoice: ImportInvoice | null): string[] {
  if (!invoice) return ['Nichts lesbar: bitte die Word-Datei hochladen.'];
  const list: string[] = [];
  if (!invoice.number?.trim()) list.push('Rechnungsnummer fehlt.');
  if (!invoice.date) list.push('Rechnungsdatum fehlt.');
  if (!invoice.recipient.name?.trim()) list.push('Empfänger fehlt.');
  if (!invoice.items.length) list.push('Positionen fehlen.');
  else if (invoice.items.some((item) => !item.description?.trim()))
    list.push('Jede Position braucht eine Beschreibung.');
  return list;
}
