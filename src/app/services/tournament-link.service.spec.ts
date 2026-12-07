import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { provideTestDependencies } from '../../testing/test-providers';
import { TournamentLink, TournamentLinkService } from './tournament-link.service';

describe('TournamentLinkService', () => {
  let service: TournamentLinkService;
  let http: HttpTestingController;
  const url = `${environment.cmsUrl}/api/tournaments`;
  const day = '2027-02-01';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    service = TestBed.inject(TournamentLinkService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function find(filter: Parameters<TournamentLinkService['find']>[0], data: object[] | null) {
    let link: TournamentLink | null | undefined;
    service.find(filter, day).subscribe((result) => (link = result));
    const request = http.expectOne((r) => r.url === url);
    if (data) request.flush({ data });
    else request.flush('down', { status: 500, statusText: 'Server Error' });
    return { link, params: request.request.params };
  }

  it('links the newest open tournament of a club event', () => {
    const { link, params } = find({ clubEvent: 'bigdarts' }, [
      { slug: 'big-darts-2027', name: 'Big Darts 2027', status: 'running', date: '2027-02-01' },
      { slug: 'big-darts-2026', name: 'Big Darts 2026', status: 'finished', date: '2026-02-01' },
    ]);
    expect(params.get('filters[clubEvent][slug][$eq]')).toBe('bigdarts');
    expect(link).toEqual({
      name: 'Big Darts 2027',
      url: `${environment.turnierUrl}/#/big-darts-2027`,
      label: 'Live-Spielplan',
      live: true,
    });
  });

  it('keeps the results of a recent tournament, not of an old one', () => {
    const recent = find({ slugPrefix: 'hallenturnier-' }, [
      {
        slug: 'hallenturnier-2027',
        name: 'Hallenturnier 2027',
        status: 'finished',
        date: '2027-01-16',
      },
    ]);
    expect(recent.params.get('filters[slug][$startsWith]')).toBe('hallenturnier-');
    expect(recent.link?.label).toBe('Ergebnisse');

    const old = find({ slugPrefix: 'hallenturnier-' }, [
      {
        slug: 'hallenturnier-2026',
        name: 'Hallenturnier 2026',
        status: 'finished',
        date: '2026-01-17',
      },
    ]);
    expect(old.link).toBeNull();
  });

  it('prefers the running tournament over a later one in registration', () => {
    const { link } = find({ slugPrefix: 'hallenturnier-' }, [
      {
        slug: 'hallenturnier-2028',
        name: 'Hallenturnier 2028',
        status: 'registration',
        date: '2028-01-15',
      },
      {
        slug: 'hallenturnier-2027',
        name: 'Hallenturnier 2027',
        status: 'running',
        date: '2027-02-01',
      },
    ]);
    expect(link?.name).toBe('Hallenturnier 2027');
    expect(link?.live).toBe(true);
  });

  it('skips past tournaments that were never finished', () => {
    const { link } = find({ clubEvent: 'bigdarts' }, [
      { slug: 'big-darts-2026', name: 'Big Darts 2026', status: 'drawn', date: '2026-02-01' },
    ]);
    expect(link).toBeNull();
  });

  it('hides drafts', () => {
    const { link } = find({ clubEvent: 'bigdarts' }, [
      { slug: 'big-darts-2027', name: 'Big Darts 2027', status: 'draft', date: '2027-03-01' },
    ]);
    expect(link).toBeNull();
  });

  it('sends no request without a filter', () => {
    let link: TournamentLink | null | undefined;
    service.find({ clubEvent: '', slugPrefix: '' }, day).subscribe((result) => (link = result));
    http.expectNone(url);
    expect(link).toBeNull();
  });

  it('hides the link when the API fails', () => {
    expect(find({ clubEvent: 'bigdarts' }, null).link).toBeNull();
  });
});
