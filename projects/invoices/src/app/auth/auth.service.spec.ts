import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@hvtdp/environment';
import { provideTestDependencies } from '@hvtdp/testing';
import { AuthService, LoginError } from './auth.service';

const LOGIN_URL = `${environment.invoicesCmsUrl}/api/auth/local`;
const SETTINGS_URL = `${environment.invoicesCmsUrl}/api/invoice-setting`;
const STORAGE_KEY = 'hvtdp-invoices-session';

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem(STORAGE_KEY);
  });

  it('logs in an account with the role Rechnungen and keeps the session', async () => {
    const login = service.login(' kassa@example.com ', 'geheim');
    const request = http.expectOne(LOGIN_URL);
    expect(request.request.body.identifier).toBe('kassa@example.com');
    request.flush({ jwt: 'token-1', user: { username: 'kassa', email: 'k@b.at' } });
    const settings = await vi.waitFor(() => http.expectOne(SETTINGS_URL));
    expect(settings.request.headers.get('Authorization')).toBe('Bearer token-1');
    settings.flush({ data: {} });
    await login;

    expect(service.loggedIn()).toBe(true);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).jwt).toBe('token-1');

    service.logout();
    expect(service.token()).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('refuses accounts without the role', async () => {
    const login = service.login('x@example.com', 'geheim');
    http.expectOne(LOGIN_URL).flush({ jwt: 'token-2', user: { username: 'x', email: 'x@b.at' } });
    (await vi.waitFor(() => http.expectOne(SETTINGS_URL))).flush(
      {},
      { status: 403, statusText: 'Forbidden' }
    );
    await expect(login).rejects.toThrow(
      new LoginError('Dieses Konto hat keine Rechte für die Rechnungen.')
    );
    expect(service.loggedIn()).toBe(false);
  });

  it('explains wrong credentials', async () => {
    const login = service.login('x@example.com', 'falsch');
    http.expectOne(LOGIN_URL).flush({}, { status: 400, statusText: 'Bad Request' });
    await expect(login).rejects.toThrow('E-Mail oder Passwort falsch.');
  });
});
