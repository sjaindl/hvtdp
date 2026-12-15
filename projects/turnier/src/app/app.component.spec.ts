import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { AppComponent } from './app.component';

describe('AppComponent (Turnierplaner shell)', () => {
  beforeEach(() => {
    localStorage.setItem('hvtdp-theme', 'light');
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
  });

  afterEach(() => {
    localStorage.removeItem('hvtdp-theme');
    TestBed.inject(DOCUMENT).documentElement.classList.remove('dark');
  });

  const render = () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('links back to the club website in the site bar, the header and the footer', () => {
    const element = render();
    const clubLinks = [...element.querySelectorAll<HTMLAnchorElement>('a')].filter(
      (link) => link.href === 'https://www.hvtdpstainz.at/'
    );
    expect(clubLinks.length).toBe(3);
    expect(element.querySelector('app-site-bar')?.textContent).toContain('Zur Vereinsseite');
  });

  it('switches between light and dark mode from the header', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const toggle = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'app-header button[aria-pressed]'
    )!;
    expect(toggle.getAttribute('aria-pressed')).toBe('false');

    toggle.click();
    await fixture.whenStable();
    expect(TestBed.inject(DOCUMENT).documentElement.classList.contains('dark')).toBe(true);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
  });

  it('shows the legal links of the club website in the footer', () => {
    const links = [...render().querySelectorAll<HTMLAnchorElement>('app-footer nav a')].map(
      (link) => link.textContent?.trim()
    );
    expect(links).toEqual(['Impressum', 'Datenschutz', 'Instagram']);
  });
});
