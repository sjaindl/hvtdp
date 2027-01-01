import { MailResult } from './settings.model';

/** Mirrors `ADDRESS` of the Strapi repo's src/utils/invoice/mail.js. */
const ADDRESS = /^[^\s@,;<>"():\\[\]]+@[^\s@,;<>"():\\[\]]+\.[^\s@,;<>"():\\[\]]+$/;
/** Strapi's `MAX_RECIPIENTS`. */
const MAX_RECIPIENTS = 10;

/** "a@x.at; b@y.at, c@z.at" → the addresses, each once ignoring case (Strapi's `recipients`). */
export function recipients(text: string | null | undefined) {
  const seen = new Set<string>();
  return (text ?? '').split(/[\s,;]+/).filter((address) => {
    const key = address.toLowerCase();
    if (!address || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Why the settings' info mail fields can't be saved, or null (Strapi's `mailRefusal`). */
export function mailRefusal({
  infoMailEnabled,
  infoMailTo,
}: {
  infoMailEnabled: boolean;
  infoMailTo: string | null;
}) {
  const addresses = recipients(infoMailTo);
  const wrong = addresses.find((address) => !ADDRESS.test(address));
  if (wrong) return `Info-Mail: „${wrong}“ ist keine E-Mail-Adresse.`;
  if (infoMailEnabled && !addresses.length)
    return 'Info-Mail: bitte mindestens eine Empfänger-Adresse eintragen.';
  if (addresses.length > MAX_RECIPIENTS) return `Info-Mail: höchstens ${MAX_RECIPIENTS} Adressen.`;
  return null;
}

/** Why a mail wasn't sent (Strapi may leave the reason out). */
export const mailError = (mail: MailResult) => mail.error || 'Grund unbekannt';
