import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@hvtdp/environment';
import { provideTestDependencies } from '@hvtdp/testing';
import { AdminAuthService } from './admin-auth.service';

const LOGIN_URL = `${environment.cmsUrl}/api/auth/local`;
const PRESETS_URL = `${environment.cmsUrl}/api/tournaments/presets`;
const CANTEEN_URL = `${environment.cmsUrl}/api/tournaments/canteen`;

describe('AdminAuthService', () => {
  let service: AdminAuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem('hvtdp-turnier-session');
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    service = TestBed.inject(AdminAuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('hvtdp-turnier-session');
  });

  it('logs in with a Turnier-Admin account and keeps the session', async () => {
    const login = service.login('admin@example.com', 'geheim');
    http
      .expectOne(LOGIN_URL)
      .flush({ jwt: 'token-1', user: { username: 'admin', email: 'a@b.at' } });
    const presets = await vi.waitFor(() => http.expectOne(PRESETS_URL));
    expect(presets.request.headers.get('Authorization')).toBe('Bearer token-1');
    presets.flush({ presets: {}, tiebreakers: [] });
    await login;

    expect(service.loggedIn()).toBe(true);
    expect(service.role()).toBe('admin');
    expect(service.user()?.username).toBe('admin');
    expect(JSON.parse(localStorage.getItem('hvtdp-turnier-session')!).jwt).toBe('token-1');

    service.logout();
    expect(service.token()).toBeNull();
    expect(localStorage.getItem('hvtdp-turnier-session')).toBeNull();
  });

  it('logs in a Kantine account with the canteen role only', async () => {
    const login = service.login('kantine@example.com', 'geheim');
    http
      .expectOne(LOGIN_URL)
      .flush({ jwt: 'token-3', user: { username: 'kantine', email: 'k@b.at' } });
    (await vi.waitFor(() => http.expectOne(PRESETS_URL))).flush(
      {},
      { status: 403, statusText: 'Forbidden' }
    );
    (await vi.waitFor(() => http.expectOne(CANTEEN_URL))).flush({ data: [] });
    await login;
    expect(service.role()).toBe('canteen');
    expect(service.isAdmin()).toBe(false);
  });

  it('turns away accounts without a Turnierplaner role', async () => {
    const login = service.login('fan@example.com', 'geheim');
    http.expectOne(LOGIN_URL).flush({ jwt: 'token-2', user: { username: 'fan', email: 'f@b.at' } });
    const presets = await vi.waitFor(() => http.expectOne(PRESETS_URL));
    presets.flush({}, { status: 403, statusText: 'Forbidden' });
    (await vi.waitFor(() => http.expectOne(CANTEEN_URL))).flush(
      {},
      { status: 403, statusText: 'Forbidden' }
    );
    await expect(login).rejects.toThrow('Dieses Konto hat keine Rechte für den Turnierplaner.');
    expect(service.loggedIn()).toBe(false);
  });

  it('reports wrong credentials', async () => {
    const login = service.login('admin@example.com', 'falsch');
    http
      .expectOne(LOGIN_URL)
      .flush(
        { error: { message: 'Invalid identifier or password' } },
        { status: 400, statusText: 'Bad Request' }
      );
    await expect(login).rejects.toThrow('E-Mail oder Passwort falsch.');
  });
});
