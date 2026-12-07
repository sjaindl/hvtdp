import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { provideTestDependencies } from '../../testing/test-providers';
import { HallOfFameComponent } from './hall-of-fame.component';

describe('HallOfFameComponent', () => {
  let component: HallOfFameComponent;
  let fixture: ComponentFixture<HallOfFameComponent>;
  let http: HttpTestingController;
  const page = (data: unknown[]) => ({ data, meta: { pagination: { page: 1, pageCount: 1 } } });
  const player = (lastName: string, squad: string, goals: number, leftYear: number | null, games: number | null = null) => ({
    documentId: lastName,
    firstName: 'Max',
    lastName,
    position: null,
    squad,
    memberSinceYear: 2014,
    leftYear,
    games,
    goals,
    image: null,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HallOfFameComponent],
      providers: provideTestDependencies(),
    }).compileComponents();

    fixture = TestBed.createComponent(HallOfFameComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  it('shows only former players with their goals, without years in the club', () => {
    http
      .expectOne((r) => r.url === `${environment.cmsUrl}/api/players`)
      .flush(
        page([
          player('Ademi', 'Ehemalig', 21, 2018),
          player('Fabian', 'Kader', 170, null),
          player('Pichler', 'Ehemalig', 28, 2020),
        ])
      );
    fixture.detectChanges();

    expect(component.players().map((p) => p.lastName)).toEqual(['Ademi', 'Pichler']);
    expect(component.totalGoals()).toBe(49);
    expect(component.topScorer()?.lastName).toBe('Pichler');
    const text: string = fixture.nativeElement.textContent;
    expect(text).not.toContain('Dabei');
    expect(text).not.toContain('Im Team seit');
    expect(text).not.toContain('2014');
  });

  it('sorts by games, most first, and alphabetically when the games are equal', () => {
    http
      .expectOne((r) => r.url === `${environment.cmsUrl}/api/players`)
      .flush(
        page([
          player('Ademi', 'Ehemalig', 21, 2018, 57),
          player('Pichler', 'Ehemalig', 28, 2020, 28),
          player('Schnitter', 'Ehemalig', 1, 2018, 113),
          player('Nikas', 'Ehemalig', 14, 2017, 28),
        ])
      );
    fixture.detectChanges();

    expect(component.players().map((p) => p.lastName)).toEqual(['Schnitter', 'Ademi', 'Nikas', 'Pichler']);
  });

  it('leaves out the top scorer while no former player has goals', () => {
    http
      .expectOne((r) => r.url === `${environment.cmsUrl}/api/players`)
      .flush(page([player('Ademi', 'Ehemalig', 0, 2018), player('Pichler', 'Ehemalig', 0, 2020)]));
    fixture.detectChanges();

    expect(component.topScorer()).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Tore von');
  });
});
