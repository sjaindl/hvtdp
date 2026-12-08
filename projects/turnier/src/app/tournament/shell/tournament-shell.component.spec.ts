import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '@hvtdp/environment';
import { routes } from '../../app.routes';
import { fixtureSnapshot } from '../testing/snapshot.fixture';

const LIVE_URL = `${environment.cmsUrl}/api/tournaments/hallenturnier-2027/live`;

describe('TournamentShellComponent', () => {
  let http: HttpTestingController;
  const original = globalThis.EventSource;

  beforeEach(() => {
    // No real stream in tests.
    globalThis.EventSource = undefined as unknown as typeof EventSource;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes, withComponentInputBinding()),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    globalThis.EventSource = original;
  });

  async function open(
    url: string,
    answer: (request: ReturnType<HttpTestingController['expectOne']>) => void
  ) {
    const harness = await RouterTestingHarness.create();
    const navigation = harness.navigateByUrl(url);
    await vi.waitFor(() => answer(http.expectOne(LIVE_URL)));
    await navigation;
    await vi.waitFor(() =>
      expect(harness.routeNativeElement?.textContent).not.toContain('wird geladen')
    );
    harness.detectChanges();
    await harness.fixture.whenStable();
    return harness.routeNativeElement as HTMLElement;
  }

  it('shows the hero and the tabs on the overview', async () => {
    const element = await open('/hallenturnier-2027', (request) =>
      request.flush(fixtureSnapshot())
    );
    await vi.waitFor(() =>
      expect(element.querySelector('h1')?.textContent).toContain('Hallenturnier 2027')
    );
    const tabs = [...element.querySelectorAll('nav[aria-label="Turnier"] a')].map((a) =>
      a.textContent?.trim()
    );
    expect(tabs).toEqual([
      'Übersicht',
      'Teams',
      'Auslosung',
      'Spielplan',
      'Tabelle',
      'Statistiken',
    ]);
    expect(element.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('Übersicht');
  });

  it('shows the page header with the tab title on a sub page', async () => {
    const element = await open('/hallenturnier-2027/tabelle', (request) =>
      request.flush(fixtureSnapshot())
    );
    await vi.waitFor(() =>
      expect(element.querySelector('h1')?.textContent?.trim()).toBe('Tabelle')
    );
    expect(element.querySelector('app-page-intro .eyebrow')?.textContent).toContain(
      'Hallenturnier 2027'
    );
    expect(element.querySelector('app-standings')).not.toBeNull();
  });

  it('says so when the tournament does not exist', async () => {
    const element = await open('/hallenturnier-2027', (request) =>
      request.flush({}, { status: 404, statusText: 'Not Found' })
    );
    await vi.waitFor(() => expect(element.textContent).toContain('Dieses Turnier gibt es nicht'));
  });
});
