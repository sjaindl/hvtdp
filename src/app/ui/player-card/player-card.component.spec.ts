import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTestDependencies } from '../../../testing/test-providers';
import { Player } from '../../shared/player';
import { PlayerCardComponent } from './player-card.component';

describe('PlayerCardComponent', () => {
  let fixture: ComponentFixture<PlayerCardComponent>;
  const player: Player = {
    id: 'ademi',
    firstName: 'Albert',
    lastName: 'Ademi',
    position: '',
    squad: 'Kader',
    memberSinceYear: 2014,
    leftYear: null,
    imageUrl: null,
    games: 12,
    goals: 1,
  };

  const render = (data: Partial<Player>): string => {
    fixture.componentRef.setInput('player', { ...player, ...data });
    fixture.detectChanges();
    return fixture.nativeElement.textContent.replace(/\s+/g, ' ');
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlayerCardComponent],
      providers: provideTestDependencies(),
    }).compileComponents();
    fixture = TestBed.createComponent(PlayerCardComponent);
  });

  it('shows squad players with "Im Team seit" and singular "Tor"', () => {
    const text = render({});
    expect(text).toContain('Im Team seit 2014');
    expect(text).toContain('12 Spiele');
    expect(text).toContain('1 Tor');
    expect(text).not.toContain('1 Tore');
  });

  it('shows former players with their years, games and goals', () => {
    const text = render({ squad: 'Ehemalig', leftYear: 2018, games: 0, goals: 21 });
    expect(text).toContain('Dabei 2014–2018');
    expect(text).not.toContain('Im Team seit');
    expect(text).toContain('0 Spiele');
    expect(text).toContain('21 Tore');
    const withoutLastYear = render({ squad: 'Ehemalig', leftYear: null });
    expect(withoutLastYear).toContain('Dabei 2014');
    expect(withoutLastYear).not.toContain('Dabei ab');
  });

  it('leaves out the years of former players when told to', () => {
    fixture.componentRef.setInput('showFormerPeriod', false);
    const text = render({ squad: 'Ehemalig', leftYear: 2018, goals: 21 });
    expect(text).not.toContain('Dabei');
    expect(text).not.toContain('Seit');
    expect(text).toContain('21 Tore');
  });

  it('shows only the last year of former players when the first is unknown', () => {
    const text = render({ squad: 'Ehemalig', memberSinceYear: null, leftYear: 2019, goals: 0 });
    expect(text).toContain('Dabei bis 2019');
    expect(text).toContain('0 Tore');
  });
});
