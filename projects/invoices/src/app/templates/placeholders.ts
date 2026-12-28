/**
 * The placeholders of an invoice template, as the designer offers them. The keys mirror the values of the Strapi
 * repo's `src/utils/invoice/template-data.js` (the Word template's `{tags}`); `seite` exists only in the footer.
 */
export interface PlaceholderGroup {
  label: string;
  footerOnly?: boolean;
  items: { key: string; label: string }[];
}

export const PLACEHOLDER_GROUPS: PlaceholderGroup[] = [
  {
    label: 'Rechnung',
    items: [
      { key: 'nummer', label: 'Nummer' },
      { key: 'datum', label: 'Datum' },
      { key: 'leistungsdatum', label: 'Leistungsdatum' },
      { key: 'betreff', label: 'Betreff' },
      { key: 'anrede', label: 'Anrede' },
      { key: 'einleitung', label: 'Einleitung' },
      { key: 'summe', label: 'Summe' },
    ],
  },
  {
    label: 'Empfänger',
    items: [
      { key: 'empfaenger.kopf', label: 'Name + Zusatz' },
      { key: 'empfaenger.name', label: 'Name' },
      { key: 'empfaenger.zusatz', label: 'Zusatz' },
      { key: 'empfaenger.strasse', label: 'Straße' },
      { key: 'empfaenger.plz', label: 'PLZ' },
      { key: 'empfaenger.ort', label: 'Ort' },
      { key: 'empfaenger.land', label: 'Land' },
    ],
  },
  {
    label: 'Zahlung',
    items: [
      { key: 'zahlungsziel', label: 'Zahlungsziel' },
      { key: 'faellig', label: 'Fällig am' },
      { key: 'skonto.prozent', label: 'Skonto %' },
      { key: 'skonto.bis', label: 'Skonto bis' },
      { key: 'skonto.betrag', label: 'Skonto-Betrag' },
      { key: 'skonto.zahlbetrag', label: 'Zahlbetrag' },
    ],
  },
  { label: 'Fußzeile', footerOnly: true, items: [{ key: 'seite', label: 'Seite x / y' }] },
];

const LABELS = new Map(
  PLACEHOLDER_GROUPS.flatMap((group) => group.items.map((item) => [item.key, item.label]))
);

/** The label a placeholder chip shows; an unknown key shows itself. */
export const placeholderLabel = (key: string) => LABELS.get(key) ?? key;
