import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { environment } from '@hvtdp/environment';
import { AdminAuthService } from './admin-auth.service';
import { ADMIN_REQUEST, authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;

  beforeEach(() => {
    localStorage.setItem(
      'hvtdp-turnier-session',
      JSON.stringify({ jwt: 'token-1', user: { username: 'admin', email: 'a@b.at' } })
    );
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('hvtdp-turnier-session');
  });

  const admin = () => ({ context: new HttpContext().set(ADMIN_REQUEST, true) });

  it('sends the token with admin requests to the CMS only', () => {
    void firstValueFrom(client.get(`${environment.cmsUrl}/api/tournaments/overview`, admin()));
    void firstValueFrom(client.get('https://example.com/data.json', admin()));
    const cms = http.expectOne(`${environment.cmsUrl}/api/tournaments/overview`);
    const other = http.expectOne('https://example.com/data.json');
    expect(cms.request.headers.get('Authorization')).toBe('Bearer token-1');
    expect(other.request.headers.has('Authorization')).toBe(false);
    cms.flush({});
    other.flush({});
  });

  it('keeps public requests anonymous and logged in on a 401', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const request = firstValueFrom(client.get(`${environment.cmsUrl}/api/tournaments/x/live`));
    const live = http.expectOne(`${environment.cmsUrl}/api/tournaments/x/live`);
    expect(live.request.headers.has('Authorization')).toBe(false);
    live.flush({}, { status: 401, statusText: 'Unauthorized' });
    await expect(request).rejects.toBeTruthy();
    expect(TestBed.inject(AdminAuthService).loggedIn()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('logs out and opens the login when the token is rejected', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const request = firstValueFrom(
      client.get(`${environment.cmsUrl}/api/tournaments/x/admin`, admin())
    );
    http
      .expectOne(`${environment.cmsUrl}/api/tournaments/x/admin`)
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    await expect(request).rejects.toBeTruthy();
    expect(TestBed.inject(AdminAuthService).loggedIn()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/admin/login'], { queryParams: { r: '/' } });
  });
});
