import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { provideTestDependencies } from '../../../testing/test-providers';
import { OWN_TEAM } from '../../shared/utils/match.util';
import { TeamLogoComponent } from './team-logo.component';

describe('TeamLogoComponent', () => {
  let fixture: ComponentFixture<TeamLogoComponent>;

  const create = (name: string) => {
    fixture = TestBed.createComponent(TeamLogoComponent);
    fixture.componentRef.setInput('name', name);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const flushTeams = () => {
    TestBed.inject(HttpTestingController)
      .expectOne((request) => request.url === `${environment.cmsUrl}/api/teams`)
      .flush({
        data: [
          {
            name: 'STT Fürndörfler',
            aliases: 'STT Fuerndörfler\nFürndörfler',
            logo: { url: '/uploads/fuerndoerfler.gif', formats: null },
          },
        ],
        meta: { pagination: { page: 1, pageCount: 1 } },
      });
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeamLogoComponent],
      providers: provideTestDependencies(),
    }).compileComponents();
  });

  it('shows the club logo for the own team', () => {
    const element = create(OWN_TEAM);
    expect(element.querySelector('img')?.getAttribute('src')).toBe('hvtdp.png');
  });

  it('finds an opponent logo by a spelling variant', () => {
    const element = create('STT Fuerndoerfler');
    flushTeams();
    expect(element.querySelector('img')?.getAttribute('src')).toBe(
      `${environment.cmsUrl}/uploads/fuerndoerfler.gif`
    );
  });

  it('falls back to the initials without a logo', () => {
    const element = create('SV Gegner');
    flushTeams();
    expect(element.querySelector('img')).toBeNull();
    expect(element.textContent?.trim()).toBe('SG');
  });
});
