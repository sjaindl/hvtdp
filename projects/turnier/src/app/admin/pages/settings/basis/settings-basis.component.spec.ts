import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { emptyDraft } from '../settings-draft';
import { SettingsBasisComponent } from './settings-basis.component';

describe('SettingsBasisComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: provideTestDependencies() }));

  const render = async () => {
    const fixture = TestBed.createComponent(SettingsBasisComponent);
    fixture.componentRef.setInput('draft', emptyDraft('football', undefined));
    fixture.componentRef.setInput('creating', true);
    fixture.componentRef.setInput('errors', {
      slug: 'Schon vergeben – bitte eine andere wählen.',
    });
    const changes: string[] = [];
    fixture.componentInstance.fieldChange.subscribe((field) => changes.push(field));
    await fixture.whenStable();
    return { fixture, changes, element: fixture.nativeElement as HTMLElement };
  };

  it('marks an invalid field with a red border, an exclamation mark and the message', async () => {
    const { element } = await render();
    const slug = element.querySelector<HTMLInputElement>('#t-slug')!;
    expect(slug.classList).toContain('form-invalid');
    expect(slug.getAttribute('aria-invalid')).toBe('true');
    expect(slug.parentElement?.querySelector('.material-icons')?.textContent?.trim()).toBe('error');
    expect(
      element.querySelector(`#${slug.getAttribute('aria-describedby')}`)?.textContent
    ).toContain('Schon vergeben');
    expect(element.querySelector('#t-name')!.classList).not.toContain('form-invalid');
  });

  it('reports edits of a marked field so its mark can go away', async () => {
    const { fixture, changes, element } = await render();
    const slug = element.querySelector<HTMLInputElement>('#t-slug')!;
    slug.value = 'hallenturnier-2028';
    slug.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(changes).toEqual(['slug']);
  });
});
