import { Editor, Node, mergeAttributes } from '@tiptap/core';

import { placeholderLabel } from './placeholders';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    placeholder: { insertPlaceholder: (key: string) => ReturnType };
    itemsTable: {
      insertItemsTable: () => ReturnType;
      toggleItemsPart: (part: ItemsPart) => ReturnType;
    };
  }
}

/**
 * A placeholder as an inline chip; saved as `<span data-placeholder="key">{key}</span>`, which Strapi fills
 * (html-template.js). The chip shows the label, the saved text the key (readable in the stored HTML).
 */
export const Placeholder = Node.create({
  name: 'placeholder',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      key: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-placeholder'),
        renderHTML: (attributes) => ({ 'data-placeholder': attributes['key'] }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-placeholder]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, { class: 'placeholder' }),
      `{${node.attrs['key']}}`,
    ];
  },

  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('span');
      dom.className = 'placeholder';
      dom.dataset['placeholder'] = node.attrs['key'];
      dom.textContent = placeholderLabel(node.attrs['key']);
      return { dom };
    };
  },

  addCommands() {
    return {
      insertPlaceholder:
        (key) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { key } }),
    };
  },
});

export type ItemsPart = 'pos' | 'menge' | 'einzelpreis' | 'betrag' | 'summe' | 'skonto';

/** The columns and rows a template can hide (mirrors `ITEM_PARTS` of the Strapi repo's html-template.js). */
export const ITEMS_PARTS: { key: ItemsPart; label: string }[] = [
  { key: 'pos', label: 'Pos.' },
  { key: 'menge', label: 'Menge' },
  { key: 'einzelpreis', label: 'Einzelpreis' },
  { key: 'betrag', label: 'Betrag' },
  { key: 'summe', label: 'Summe' },
  { key: 'skonto', label: 'Skonto' },
];

const isItemsPart = (part: string): part is ItemsPart =>
  ITEMS_PARTS.some(({ key }) => key === part);

/** The columns of the sample, in their order (Beschreibung always shows). */
const SAMPLE_COLUMNS: { key: ItemsPart | 'beschreibung'; header: string; cell: string }[] = [
  { key: 'pos', header: 'Pos.', cell: '1' },
  { key: 'beschreibung', header: 'Beschreibung', cell: 'Position' },
  { key: 'menge', header: 'Menge', cell: '1' },
  { key: 'einzelpreis', header: 'Einzelpreis', cell: '€ 100.-' },
  { key: 'betrag', header: 'Betrag', cell: '€ 100.-' },
];

/** The sample table without the `hidden` parts, by the rules Strapi renders it with (html-template.js `itemsTable`). */
function sampleTable(hidden: ItemsPart[]) {
  const columns = SAMPLE_COLUMNS.filter(({ key }) => !hidden.includes(key as ItemsPart));
  const span = columns.length === 1 ? ' colspan="2"' : '';
  const label = Math.max(columns.length - 1, 1);
  const cells = (tag: string, text: (column: (typeof columns)[number]) => string) =>
    columns
      .map((column) => {
        const className = column.key === 'pos' ? 'pos' : column.key === 'beschreibung' ? '' : 'num';
        return `<${tag}${className ? ` class="${className}"` : ''}${span}>${text(column)}</${tag}>`;
      })
      .join('');
  const sumRow = (className: string, text: string, amount: string) =>
    `<tr class="${className}"><td colspan="${label}">${text}</td><td class="num">${amount}</td></tr>`;
  const sum = hidden.includes('summe') ? '' : sumRow('summe', 'Summe', '€ 100.-');
  const discount = hidden.includes('skonto')
    ? ''
    : sumRow('skonto', 'abzüglich Skonto (wenn die Zahlungsbedingung eines hat)', '€ 2.-');
  return (
    '<table class="positionen">' +
    `<thead><tr>${cells('th', (column) => column.header)}</tr></thead>` +
    `<tbody><tr>${cells('td', (column) => column.cell)}</tr></tbody>` +
    (sum || discount ? `<tfoot>${sum}${discount}</tfoot>` : '') +
    '</table>'
  );
}

/**
 * The item table (positions, sum, Skonto) as one block; Strapi renders it, the sheet shows a sample. `hide`: the
 * columns and rows it leaves out, saved as `data-hide="menge,skonto"` (none: no attribute).
 */
export const ItemsTable = Node.create({
  name: 'itemsTable',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      hide: {
        default: [] as ItemsPart[],
        parseHTML: (element) =>
          (element.getAttribute('data-hide') ?? '')
            .split(',')
            .map((part) => part.trim())
            .filter(isItemsPart),
        renderHTML: (attributes) =>
          attributes['hide'].length ? { 'data-hide': attributes['hide'].join(',') } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-block="positionen"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-block': 'positionen', class: 'items-table' }),
    ];
  },

  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      dom.className = 'items-table';
      dom.dataset['block'] = 'positionen';
      dom.contentEditable = 'false';
      const draw = (hidden: ItemsPart[]) =>
        (dom.innerHTML = `<span class="items-table-label">Positionen</span>${sampleTable(hidden)}`);
      draw(node.attrs['hide']);
      return {
        dom,
        // A changed `hide` redraws the sample in place.
        update: (updated) => {
          if (updated.type !== node.type) return false;
          draw(updated.attrs['hide']);
          return true;
        },
      };
    };
  },

  addCommands() {
    return {
      insertItemsTable:
        () =>
        ({ commands }) =>
          commands.insertContent({ type: this.name }),
      toggleItemsPart:
        (part) =>
        ({ editor, commands }) => {
          const hidden: ItemsPart[] = editor.getAttributes(this.name)['hide'] ?? [];
          const next = hidden.includes(part)
            ? hidden.filter((key) => key !== part)
            : ITEMS_PARTS.map(({ key }) => key).filter(
                (key) => key === part || hidden.includes(key)
              );
          return commands.updateAttributes(this.name, { hide: next });
        },
    };
  },
});

/** Whether the document already has the item table (a template prints it once). */
export function hasItemsTable(doc: Editor['state']['doc']) {
  let found = false;
  doc.descendants((node) => {
    if (node.type.name === ItemsTable.name) found = true;
    return !found;
  });
  return found;
}
