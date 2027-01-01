import { TemplatePage } from '../shared/template.model';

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

const ph = (key: string) => `<span data-placeholder="${key}">{${key}}</span>`;

/** The layout a new template starts with: letterhead, address block, dates, text, items, terms. */
export const STARTER_HTML = [
  '<table><tbody><tr>',
  '<td><h2>Name des Vereins</h2><p>Straße 1 · 1234 Ort<br>office@verein.example</p></td>',
  '<td><p style="text-align: right"><strong>RECHNUNG</strong></p></td>',
  '</tr></tbody></table>',
  '<p></p>',
  `<p>${ph('empfaenger.kopf')}<br>${ph('empfaenger.strasse')}<br>${ph('empfaenger.plz')} ${ph('empfaenger.ort')}</p>`,
  `<p style="text-align: right">Rechnungsdatum: ${ph('datum')}<br>Rechnung Nr. ${ph('nummer')}</p>`,
  `<h3>${ph('betreff')}</h3>`,
  `<p>${ph('anrede')}</p>`,
  `<p>${ph('einleitung')}</p>`,
  '<div data-block="positionen"></div>',
  `<p>Zahlungsziel: ${ph('zahlungsziel')}</p>`,
  '<p>Mit freundlichen Grüßen</p>',
].join('');

export const STARTER_FOOTER = `<p style="text-align: center">Name des Vereins · IBAN AT00 0000 0000 0000 0000 · Seite ${ph('seite')}</p>`;
