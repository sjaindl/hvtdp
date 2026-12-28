import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';

import { PLACEHOLDER_GROUPS, placeholderLabel } from './placeholders';
import { STARTER_HTML } from './starter-template';
import { ItemsTable, Placeholder } from './template-nodes';

const editor = (content: string) =>
  new Editor({
    element: document.createElement('div'),
    extensions: [StarterKit, Placeholder, ItemsTable],
    content,
  });

describe('template nodes', () => {
  it('keep placeholders and the item table as Strapi reads them', () => {
    const html = editor(
      '<p>Nr. <span data-placeholder="nummer">{nummer}</span></p><div data-block="positionen"></div>'
    ).getHTML();
    expect(html).toBe(
      '<p>Nr. <span data-placeholder="nummer" class="placeholder">{nummer}</span></p><div data-block="positionen" class="items-table"></div>'
    );
  });

  it('show the label in the editor and insert at the cursor', () => {
    const instance = editor('<p>Datum: </p>');
    instance.commands.focus('end');
    instance.commands.insertPlaceholder('datum');
    expect(instance.getHTML()).toContain(
      '<span data-placeholder="datum" class="placeholder">{datum}</span>'
    );
    expect(instance.view.dom.querySelector('[data-placeholder=datum]')?.textContent).toBe('Datum');
    instance.commands.insertItemsTable();
    expect(instance.getHTML()).toContain('data-block="positionen"');
  });

  it('start from a layout with the item table and only known placeholders', () => {
    const html = editor(STARTER_HTML).getHTML();
    expect(html).toContain('data-block="positionen"');
    const keys = [...html.matchAll(/data-placeholder="([a-z.]+)"/g)].map((match) => match[1]);
    expect(keys.length).toBeGreaterThan(5);
    for (const key of keys) expect(placeholderLabel(key)).not.toBe(key);
  });

  it('offer every placeholder once', () => {
    const keys = PLACEHOLDER_GROUPS.flatMap((group) => group.items.map((item) => item.key));
    expect(new Set(keys).size).toBe(keys.length);
  });
});
