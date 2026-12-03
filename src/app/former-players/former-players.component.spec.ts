import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { provideTestDependencies } from '../../testing/test-providers';
import { FormerPlayersComponent } from './former-players.component';

describe('FormerPlayersComponent', () => {
  let component: FormerPlayersComponent;
  let fixture: ComponentFixture<FormerPlayersComponent>;
  let http: HttpTestingController;
  const page = (data: unknown[]) => ({ data, meta: { pagination: { page: 1, pageCount: 1 } } });
  const player = (lastName: string, squad: string, goals: number, leftYear: number | null) => ({
    documentId: lastName,
    firstName: 'Max',
    lastName,
    position: null,
    squad,
    memberSinceYear: 2014,
    leftYear,
    games: null,
    goals,
    image: null,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormerPlayersComponent],
      providers: provideTestDependencies(),
    }).compileComponents();

    fixture = TestBed.createComponent(FormerPlayersComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  it('shows only former players with their goals and years in the club', () => {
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
    expect(text).toContain('Dabei 2014–2020');
    expect(text).not.toContain('Im Team seit');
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
