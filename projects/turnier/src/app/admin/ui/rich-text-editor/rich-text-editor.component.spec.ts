import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';

import { RichTextEditorComponent } from './rich-text-editor.component';

@Component({
  template: `<app-rich-text-editor
    labelledBy="label"
    [(ngModel)]="text"
    (ngModelChange)="changes.set(changes() + 1)"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RichTextEditorComponent],
})
class HostComponent {
  readonly text = signal('Ein **fetter** Text\n\nZweiter Absatz');
  readonly changes = signal(0);
}

describe('RichTextEditorComponent', () => {
  const render = async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      host: fixture.componentInstance,
      editable: element.querySelector<HTMLElement>('[contenteditable]')!,
      button: (label: string) =>
        element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!,
    };
  };

  it('shows the Markdown as formatted text without reporting a change', async () => {
    const { host, editable } = await render();
    expect(editable.querySelector('strong')?.textContent).toBe('fetter');
    expect(editable.querySelectorAll('p').length).toBe(2);
    expect(editable.getAttribute('aria-labelledby')).toBe('label');
    expect(host.changes()).toBe(0);
  });

  it('offers no undo for the loaded text', async () => {
    const { fixture, host, editable, button } = await render();
    expect(button('Rückgängig').disabled).toBe(true);

    host.text.set('## Ablauf');
    await fixture.whenStable();
    expect(button('Rückgängig').disabled).toBe(true);
    expect(editable.querySelector('h2')?.textContent).toBe('Ablauf');
  });

  it('writes formatting from the toolbar back as Markdown', async () => {
    const { fixture, host, editable, button } = await render();
    // Select the word "Text" in the first paragraph.
    const textNode = editable.querySelector('p')!.lastChild!;
    const range = document.createRange();
    range.setStart(textNode, 1);
    range.setEnd(textNode, 5);
    editable.focus();
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    await fixture.whenStable();

    button('Unterstrichen').click();
    await fixture.whenStable();

    expect(host.text()).toBe('Ein **fetter** <u>Text</u>\n\nZweiter Absatz');
    expect(button('Unterstrichen').getAttribute('aria-pressed')).toBe('true');
    expect(button('Rückgängig').disabled).toBe(false);
  });

  it('shows a new value from outside', async () => {
    const { fixture, host, editable } = await render();
    host.text.set('## Ablauf');
    await fixture.whenStable();
    expect(editable.querySelector('h2')?.textContent).toBe('Ablauf');
  });

  it('turns the current paragraph into a heading of the chosen size and back', async () => {
    const { fixture, host, editable } = await render();
    const select = (fixture.nativeElement as HTMLElement).querySelector('select')!;
    const choose = async (value: string) => {
      select.value = value;
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    // The cursor lands at the end, in the second paragraph.
    editable.focus();

    await choose('3');
    expect(host.text()).toBe('Ein **fetter** Text\n\n### Zweiter Absatz');
    expect(select.value).toBe('3');

    await choose('2');
    expect(host.text()).toBe('Ein **fetter** Text\n\n## Zweiter Absatz');

    await choose('paragraph');
    expect(host.text()).toBe('Ein **fetter** Text\n\nZweiter Absatz');
  });
});
