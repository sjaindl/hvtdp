import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { provideTestDependencies } from '../../testing/test-providers';
import { MatchInfo } from '../shared/match-info';
import { ChampionshipComponent } from './championship.component';

describe('ChampionshipComponent', () => {
  let component: ChampionshipComponent;
  let fixture: ComponentFixture<ChampionshipComponent>;
  let http: HttpTestingController;
  const api = `${environment.cmsUrl}/api`;
  const page = (data: unknown[]) => ({ data, meta: { pagination: { page: 1, pageCount: 1 } } });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChampionshipComponent],
      providers: provideTestDependencies(),
    }).compileComponents();

    fixture = TestBed.createComponent(ChampionshipComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the newest season with its league and notes when the URL has no season', () => {
    http
      .expectOne((r) => r.url === `${api}/seasons`)
      .flush(
        page([
          {
            key: '2026-2027',
            league: 'Liga B',
            preface: 'Play-off am Saisonende.\n\nZweiter Absatz.',
            postResults: null,
          },
          { key: '2025-2026', league: 'Liga B', preface: null, postResults: null },
        ])
      );
    expect(component.season()).toBe('2026-2027');
    expect(component.seasonInfo()?.league).toBe('Liga B');
    expect(component.paragraphs(component.seasonInfo()?.preface)).toEqual([
      'Play-off am Saisonende.',
      'Zweiter Absatz.',
    ]);

    for (const type of ['standings', 'scorers', 'matches']) {
      const request = http.expectOne((r) => r.url === `${api}/${type}`);
      expect(request.request.params.get('filters[season][key][$eq]')).toBe('2026-2027');
      request.flush(page([]));
    }
    expect(component.loaded()).toBe(true);
    expect(component.competitionName).toBe('STT-Meisterschaft · Liga B');
  });

  it('shows an earlier cup season without a table', () => {
    component.seasons.set([
      { key: '2026-2027', league: 'Liga B', preface: '', postResults: '' },
      { key: '2016-2017', league: 'Südweststeirercup', preface: '', postResults: '' },
    ]);
    component.season.set('2016-2017');
    component.loaded.set(true);
    fixture.detectChanges();

    expect(component.competitionName).toBe('Südweststeirercup');
    expect(fixture.nativeElement.textContent).toContain('Keine Tabelle');
    expect(fixture.nativeElement.textContent).not.toContain('Noch keine Tabelle');
  });

  it('links results to their newest match report', () => {
    const news = (newsId: number, matchId: number | null) => ({
      newsId,
      date: '2026-10-24',
      title: `News ${newsId}`,
      content: null,
      image: null,
      homeImage: null,
      category: matchId ? 'Spielbericht' : 'Turnier',
      match: matchId ? { id: matchId } : null,
    });
    http
      .expectOne((r) => r.url === `${api}/news-items`)
      .flush(page([news(12, 71), news(11, 71), news(10, null)]));
    expect(component.reportFor({ id: 71 } as MatchInfo)).toBe(12);
    expect(component.reportFor({ id: 5 } as MatchInfo)).toBeNull();
  });
});
