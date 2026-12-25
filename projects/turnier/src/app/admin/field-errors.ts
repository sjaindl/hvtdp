import { HttpErrorResponse } from '@angular/common/http';

/** Problems of form fields: field name (as in the Strapi request) → German message. */
export type FieldErrors = Partial<Record<string, string>>;

/** Labels of the tournament fields, for the toast ("Adresse: schon vergeben."). */
export const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  slug: 'Adresse',
  fields: 'Felder',
  stages: 'Turnierstufen',
  date: 'Datum',
  startTime: 'Beginn',
  venue: 'Ort',
  livestreamUrl: 'Livestream',
};

interface StrapiFieldError {
  path?: unknown;
  message?: unknown;
}

/**
 * Field errors of a Strapi validation error (`error.details.errors[]`, each with the field in `path[0]`);
 * empty for any other error.
 */
export function fieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof HttpErrorResponse)) return {};
  const details: StrapiFieldError[] = error.error?.error?.details?.errors ?? [];
  const result: FieldErrors = {};
  for (const entry of Array.isArray(details) ? details : []) {
    const field = Array.isArray(entry.path) ? entry.path[0] : null;
    if (typeof field !== 'string' || result[field]) continue;
    result[field] = germanMessage(String(entry.message ?? ''));
  }
  return result;
}

/** One line for the toast: "Adresse: schon vergeben – bitte eine andere wählen." */
export function fieldErrorSummary(errors: FieldErrors): string | null {
  const lines = Object.entries(errors).map(
    ([field, message]) => `${FIELD_LABELS[field] ?? field}: ${lowerFirst(message ?? '')}`
  );
  return lines.length ? lines.join(' ') : null;
}

function germanMessage(message: string): string {
  if (/must be unique/i.test(message)) return 'Schon vergeben – bitte eine andere wählen.';
  if (/must be defined|required/i.test(message)) return 'Bitte ausfüllen.';
  return message || 'Ungültiger Wert.';
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
