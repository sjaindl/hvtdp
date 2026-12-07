import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { provideTestDependencies } from '../../testing/test-providers';
import { TeamComponent } from './team.component';

describe('TeamComponent', () => {
  let component: TeamComponent;
  let fixture: ComponentFixture<TeamComponent>;
  let http: HttpTestingController;
  const page = (data: unknown[]) => ({ data, meta: { pagination: { page: 1, pageCount: 1 } } });
  const player = (lastName: string, position: string, games: number, squad = 'Kader') => ({
    documentId: lastName,
    firstName: 'Max',
    lastName,
    position,
    squad,
    memberSinceYear: 2014,
    leftYear: null,
    games,
    goals: 0,
    image: null,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeamComponent],
      providers: provideTestDependencies(),
    }).compileComponents();

    fixture = TestBed.createComponent(TeamComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('sorts the players within each position by games, alphabetically when equal', () => {
    http
      .expectOne((r) => r.url === `${environment.cmsUrl}/api/players`)
      .flush(
        page([
          player('Bohacek', 'Stürmer', 160),
          player('Abel', 'Verteidiger', 20),
          player('Zach', 'Verteidiger', 90),
          player('Fabian', 'Stürmer', 170),
          player('Moser', 'Verteidiger', 20),
          player('Primus', 'Mittelfeld', 98, 'Aktiv'),
          player('Huber', 'Mittelfeld', 40, 'Aktiv'),
        ])
      );

    const groups = component
      .positionGroups()
      .map((group) => [group.position, group.players.map((p) => p.lastName)]);
    expect(groups).toEqual([
      ['Verteidiger', ['Zach', 'Abel', 'Moser']],
      ['Stürmer', ['Fabian', 'Bohacek']],
    ]);
    expect(component.activePlayers().map((p) => p.lastName)).toEqual(['Primus', 'Huber']);
  });
});
