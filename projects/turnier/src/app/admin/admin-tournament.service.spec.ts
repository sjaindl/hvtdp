import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@hvtdp/environment';
import { provideTestDependencies } from '@hvtdp/testing';
import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { fixtureSnapshot } from '../tournament/testing/snapshot.fixture';
import { AdminApiService } from './admin-api.service';
import { AdminTournamentService } from './admin-tournament.service';

const ADMIN_URL = `${environment.cmsUrl}/api/tournaments/doc-1/admin`;

describe('AdminTournamentService', () => {
  let service: AdminTournamentService;
  let api: AdminApiService;
  let http: HttpTestingController;
  const original = globalThis.EventSource;

  beforeEach(() => {
    // The stream is covered by the live service's spec; here it must not connect.
    globalThis.EventSource = undefined as unknown as typeof EventSource;
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    service = TestBed.inject(AdminTournamentService);
    api = TestBed.inject(AdminApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    service.close();
    http.verify();
    globalThis.EventSource = original;
    localStorage.removeItem('hvtdp-turnier-active');
  });

  async function open() {
    service.open('doc-1');
    http.expectOne(ADMIN_URL).flush(fixtureSnapshot());
    await vi.waitFor(() => expect(service.state()).toBe('ready'));
  }

  it('loads the admin snapshot and remembers the tournament', async () => {
    await open();
    expect(service.tournament()?.name).toBe('Hallenturnier 2027');
    expect(service.drawn()).toBe(true);
    expect(service.started()).toBe(true);
    expect(localStorage.getItem('hvtdp-turnier-active')).toBe('doc-1');
  });

  it('saves a change and loads the snapshot again', async () => {
    await open();
    const run = service.run(() => api.drawNext('doc-1'));
    expect(service.saveState()).toBe('saving');
    http.expectOne(`${environment.cmsUrl}/api/tournaments/doc-1/draw/next`).flush({ revealed: 1 });
    await vi.waitFor(() => http.expectOne(ADMIN_URL).flush(fixtureSnapshot()));
    expect(await run).toEqual({ revealed: 1 });
    expect(service.saveState()).toBe('saved');
  });

  it('stays busy until the new snapshot is loaded', async () => {
    await open();
    const run = service.run(() => api.drawNext('doc-1'));
    expect(service.busy()).toBe(true);
    http.expectOne(`${environment.cmsUrl}/api/tournaments/doc-1/draw/next`).flush({ revealed: 1 });
    const reload = await vi.waitFor(() => http.expectOne(ADMIN_URL));
    expect(service.busy()).toBe(true);
    reload.flush(fixtureSnapshot());
    await run;
    expect(service.busy()).toBe(false);
  });

  it('shows the server message when a change is refused', async () => {
    await open();
    const toast = vi.spyOn(TestBed.inject(ToastService), 'showError');
    const run = service.run(() => api.drawConfirm('doc-1'));
    http
      .expectOne(`${environment.cmsUrl}/api/tournaments/doc-1/draw/confirm`)
      .flush(
        { error: { message: 'Es sind noch nicht alle Lose gezogen.' } },
        { status: 409, statusText: 'Conflict' }
      );
    await vi.waitFor(() => http.expectOne(ADMIN_URL).flush(fixtureSnapshot()));
    expect(await run).toBeUndefined();
    expect(service.saveState()).toBe('error');
    expect(toast).toHaveBeenCalledWith('Das hat nicht geklappt.', expect.anything());
  });

  it('lets the caller word the toast of a failed change', async () => {
    await open();
    const toast = vi.spyOn(TestBed.inject(ToastService), 'showError');
    const run = service.run(() => api.drawConfirm('doc-1'), undefined, {
      onError: () => 'Adresse: schon vergeben.',
    });
    http
      .expectOne(`${environment.cmsUrl}/api/tournaments/doc-1/draw/confirm`)
      .flush({ error: { message: 'Invalid' } }, { status: 400, statusText: 'Bad Request' });
    await vi.waitFor(() => http.expectOne(ADMIN_URL).flush(fixtureSnapshot()));
    await run;
    expect(toast).toHaveBeenCalledWith('Das hat nicht geklappt.', 'Adresse: schon vergeben.');
  });

  it('forgets a tournament that no longer exists', async () => {
    service.open('doc-1');
    http.expectOne(ADMIN_URL).flush({}, { status: 404, statusText: 'Not Found' });
    await vi.waitFor(() => expect(service.state()).toBe('not-found'));
    expect(service.lastId()).toBeNull();
  });
});
