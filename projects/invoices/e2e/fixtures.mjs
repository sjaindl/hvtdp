// Invoices for the import test, rendered by Chromium as PDF at run time (no real invoices in the repo). The layout is
// a plain letter-style invoice as the Strapi import parser expects it (hvtdp-strapi-invoices src/utils/invoice/parse.js):
// recipient block above the invoice date, labels, item table, total.

const euro = (cents) =>
  `€ ${Math.floor(cents / 100).toLocaleString('de-AT').replace(/ /g, '.')}${cents % 100 ? `,${String(cents % 100).padStart(2, '0')}` : '.-'}`;
const escape = (text) => String(text).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

/**
 * A PDF (Buffer) of an invoice. `number: null` leaves the number out (an incomplete invoice); items are
 * `{ description, quantity, cents }`.
 */
export async function invoicePdf(
  browser,
  { number, recipient, street = 'Hauptplatz 1', place = '8510 Stainz', date = '05.05.2024', items }
) {
  const total = items.reduce((sum, item) => sum + item.quantity * item.cents, 0);
  const lines = [
    'Testverein · Vereinsweg 9 · 8510 Stainz · info@testverein.example',
    '',
    recipient,
    street,
    place,
    '',
    `Rechnungsdatum: ${date}`,
    ...(number ? [`Rechnung Nr. ${number}`] : []),
    'Betreff: Sponsoring',
    '',
    'Sehr geehrte Damen und Herren,',
    'vielen Dank für Ihre Unterstützung.',
    '',
    'Beschreibung Menge Einzelpreis Betrag',
    ...items.map((item) => `${item.description} ${item.quantity} ${euro(item.cents)} ${euro(item.quantity * item.cents)}`),
    '',
    'Zahlungsziel: 30 Tage netto',
    `Gesamt brutto ${euro(total)}`,
  ];
  const page = await browser.newPage();
  try {
    await page.setContent(
      `<html><body style="font: 12pt sans-serif">${lines.map((line) => `<p style="margin: 0 0 4pt">${escape(line) || '&nbsp;'}</p>`).join('')}</body></html>`
    );
    return await page.pdf({ format: 'A4' });
  } finally {
    await page.close();
  }
}
