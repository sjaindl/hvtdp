import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { provideTestDependencies } from '../../testing/test-providers';
import { HundredClubComponent } from './hundred-club.component';

describe('HundredClubComponent', () => {
  let component: HundredClubComponent;
  let fixture: ComponentFixture<HundredClubComponent>;
  let http: HttpTestingController;
  const page = (data: unknown[]) => ({ data, meta: { pagination: { page: 1, pageCount: 1 } } });
  const player = (lastName: string, squad: string, games: number, leftYear: number | null) => ({
    documentId: lastName,
    firstName: 'Max',
    lastName,
    position: null,
    squad,
    memberSinceYear: 2015,
    leftYear,
    games,
    goals: 3,
    image: null,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HundredClubComponent],
      providers: provideTestDependencies(),
    }).compileComponents();

    fixture = TestBed.createComponent(HundredClubComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  it('shows the players with 100 games and more of every status, and the ones close to it', () => {
    http
      .expectOne((r) => r.url === `${environment.cmsUrl}/api/players`)
      .flush(
        page([
          player('Fabian', 'Kader', 165, null),
          player('Primus', 'Aktiv', 98, null),
          player('Schnitter', 'Ehemalig', 113, 2018),
          player('Seidl', 'Kader', 40, null),
        ])
      );
    fixture.detectChanges();

    expect(component.members().map((p) => p.lastName)).toEqual(['Fabian', 'Schnitter']);
    expect(component.candidates().map((p) => p.lastName)).toEqual(['Primus']);
    expect(component.totalGames()).toBe(278);
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Platz 1');
    expect(text).toContain('Dabei 2015–2018');
    expect(text).toContain('Bald im Club');
    expect(text).toContain('Noch 2 Spiele');
    expect(text).not.toContain('Seidl');
  });

  it('gives players with the same number of games the same place', () => {
    http
      .expectOne((r) => r.url === `${environment.cmsUrl}/api/players`)
      .flush(
        page([
          player('Fabian', 'Kader', 165, null),
          player('Kuss', 'Kader', 120, null),
          player('Lang', 'Aktiv', 120, null),
          player('Reiter', 'Kader', 101, null),
        ])
      );
    fixture.detectChanges();

    expect(component.places()).toEqual([1, 2, 2, 4]);
  });
});
