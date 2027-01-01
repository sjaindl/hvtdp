export type TemplateKind = 'docx' | 'html';
/** What a kind shows: icon and label in the template list, the name suffix of a designer copy. */
export const TEMPLATE_KINDS: Record<
  TemplateKind,
  { icon: string; label: string; copySuffix: string }
> = {
  docx: { icon: 'description', label: 'Word', copySuffix: 'bearbeitet' },
  html: { icon: 'design_services', label: 'Designer', copySuffix: 'Kopie' },
};
export type TemplateFont = 'sans' | 'serif' | 'narrow';

/** Page setup of an HTML template: margins and footer height in mm, font size in pt (Strapi html-template.js). */
export interface TemplatePage {
  top: number;
  right: number;
  bottom: number;
  left: number;
  footer: number;
  font: TemplateFont;
  size: number;
}

/** An invoice template: a Word file (`docx`) or the designer's HTML (`html`); one is active. */
export interface InvoiceTemplate {
  documentId: string;
  name: string;
  kind: TemplateKind;
  html: string | null;
  footerHtml: string | null;
  page: TemplatePage | null;
  active: boolean;
  file: { name: string; url: string } | null;
  updatedAt: string;
}
