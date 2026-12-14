import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { FieldErrors } from '../../../field-errors';
import { Draft, emptyDraft } from '../settings-draft';
import { SettingsBasisComponent } from './settings-basis.component';

describe('SettingsBasisComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: provideTestDependencies() }));

  const render = async (options: { errors?: FieldErrors; draft?: Partial<Draft> } = {}) => {
    const fixture = TestBed.createComponent(SettingsBasisComponent);
    const draft = {
      ...emptyDraft('football', undefined),
      slug: 'hallenturnier-2027',
      ...options.draft,
    };
    fixture.componentRef.setInput('draft', draft);
    fixture.componentRef.setInput('errors', options.errors ?? {});
    const changes: string[] = [];
    fixture.componentInstance.fieldChange.subscribe((field) => changes.push(field));
    await fixture.whenStable();
    return { fixture, draft, changes, element: fixture.nativeElement as HTMLElement };
  };

  const type = async (
    fixture: { whenStable(): Promise<unknown> },
    input: HTMLInputElement,
    value: string
  ) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  it('marks an invalid field with a red border, an exclamation mark and the message', async () => {
    const { element } = await render({ errors: { name: 'Bitte gib dem Turnier einen Namen.' } });
    const name = element.querySelector<HTMLInputElement>('#t-name')!;
    expect(name.classList).toContain('form-invalid');
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(name.parentElement?.querySelector('.material-icons')?.textContent?.trim()).toBe('error');
    expect(
      element.querySelector(`#${name.getAttribute('aria-describedby')}`)?.textContent
    ).toContain('Bitte gib dem Turnier einen Namen.');
  });

  it('shows the address as text and changes it in a dialog, with the warning there', async () => {
    const { fixture, draft, changes, element } = await render({ draft: { status: 'running' } });
    expect(element.querySelector('#t-slug')).toBeNull();
    expect(element.textContent).toContain('…/#/hallenturnier-2027');

    element.querySelector<HTMLButtonElement>('button[aria-label="Adresse ändern"]')!.click();
    await fixture.whenStable();
    const dialog = element.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Ändern macht geteilte Links');
    const slug = dialog.querySelector<HTMLInputElement>('#t-slug')!;
    await type(fixture, slug, 'Hallen Turnier');
    expect(dialog.textContent).toContain('Nur Kleinbuchstaben');

    await type(fixture, slug, 'hallenturnier-2028');
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    expect(draft.slug).toBe('hallenturnier-2028');
    expect(changes).toEqual(['slug']);
    expect(element.querySelector('[role="dialog"]')).toBeNull();
  });

  it('opens the dialog with the message when the address is taken', async () => {
    const { element } = await render({
      errors: { slug: 'Schon vergeben – bitte eine andere wählen.' },
    });
    const slug = element.querySelector<HTMLInputElement>('[role="dialog"] #t-slug')!;
    expect(slug.classList).toContain('form-invalid');
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain('Schon vergeben');
  });
});
