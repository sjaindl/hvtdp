import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { provideTestDependencies } from '../../testing/test-providers';
import { MembershipComponent } from './membership.component';

describe('MembershipComponent', () => {
  let component: MembershipComponent;
  let fixture: ComponentFixture<MembershipComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MembershipComponent],
      providers: provideTestDependencies(),
    }).compileComponents();

    fixture = TestBed.createComponent(MembershipComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the "as of" date of each member list from the team page', () => {
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${environment.cmsUrl}/api/team-page`).flush({
      data: {
        squadAsOf: '2025-12-01',
        activeMembersAsOf: '2026-09-11',
        supportingMembersAsOf: null,
        kidsMembersAsOf: '2026-10-23',
      },
    });
    expect(component.groups().map((group) => group.asOf)).toEqual([
      'Stand 11.09.2026',
      '',
      'Stand 23.10.2026',
    ]);
  });

  it('marks the first member of each last-name initial', () => {
    const http = TestBed.inject(HttpTestingController);
    const page = (data: unknown[]) => ({ data, meta: { pagination: { page: 1, pageCount: 1 } } });
    const requests = http.match((r) => r.url === `${environment.cmsUrl}/api/members`);
    const active = requests.find((r) => r.request.params.get('filters[type][$eq]') === 'Aktiv')!;
    active.flush(
      page([
        { firstName: 'Anna', lastName: 'Huber' },
        { firstName: 'Hans', lastName: 'Huber' },
        { firstName: 'Otto', lastName: 'Oberer' },
        { firstName: 'Eva', lastName: ' ÖLLER' },
        { firstName: 'Max', lastName: 'ott' },
        { firstName: 'Paul', lastName: 'Pichler' },
      ])
    );
    expect(component.groups()[0].members.map(({ initial, rest }) => [initial, rest])).toEqual([
      ['H', 'uber'],
      ['', 'Huber'],
      ['O', 'berer'],
      ['', 'Öller'],
      ['', 'ott'],
      ['P', 'ichler'],
    ]);
  });
});
