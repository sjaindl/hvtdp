import { MailResult } from './settings.model';

/** Mirrors `ADDRESS` of the Strapi repo's src/utils/invoice/mail.js. */
const ADDRESS = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

/** "a@x.at; b@y.at, c@z.at" → the addresses (Strapi's `recipients`). */
export const recipients = (text: string | null | undefined) =>
  (text ?? '').split(/[\s,;]+/).filter(Boolean);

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
  return null;
}

/** Why a mail wasn't sent (Strapi may leave the reason out). */
export const mailError = (mail: MailResult) => mail.error || 'Grund unbekannt';
