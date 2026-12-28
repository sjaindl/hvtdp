import { Node, mergeAttributes } from '@tiptap/core';

import { placeholderLabel } from './placeholders';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    placeholder: { insertPlaceholder: (key: string) => ReturnType };
    itemsTable: { insertItemsTable: () => ReturnType };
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

/** The item table (positions, sum, Skonto) as one block; Strapi renders it, the sheet shows a sample. */
export const ItemsTable = Node.create({
  name: 'itemsTable',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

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
    return () => {
      const dom = document.createElement('div');
      dom.className = 'items-table';
      dom.dataset['block'] = 'positionen';
      dom.contentEditable = 'false';
      const cells = (row: string[], tag: string) =>
        row.map((cell, i) => `<${tag}${i > 1 ? ' class="num"' : ''}>${cell}</${tag}>`).join('');
      dom.innerHTML =
        '<span class="items-table-label">Positionen</span><table class="positionen">' +
        `<thead><tr>${cells(['Pos.', 'Beschreibung', 'Menge', 'Einzelpreis', 'Betrag'], 'th')}</tr></thead>` +
        `<tbody><tr>${cells(['1', 'Position', '1', '€ 100.-', '€ 100.-'], 'td')}</tr></tbody>` +
        '<tfoot><tr class="summe"><td colspan="4">Summe</td><td class="num">€ 100.-</td></tr></tfoot></table>';
      return { dom };
    };
  },

  addCommands() {
    return {
      insertItemsTable:
        () =>
        ({ commands }) =>
          commands.insertContent({ type: this.name }),
    };
  },
});
