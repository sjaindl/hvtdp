import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideTestDependencies } from '../../testing/test-providers';
import { CalendarService } from '../services/calendar.service';
import { ChampionshipService } from '../services/championship.service';
import { CmsService } from '../services/cms.service';
import { Announcement } from '../shared/announcement';
import { CalendarEntry } from '../shared/calendar';
import { MatchInfo } from '../shared/match-info';
import { CalendarUtil } from '../shared/utils/calendar.util';
import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  let component: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;
  let championship: Pick<MockedObject<ChampionshipService>, 'getLastResult' | 'getNextMatch'>;
  let cms: Pick<
    MockedObject<CmsService>,
    'getNews' | 'getMatchReport' | 'getSingle' | 'getCollection'
  >;
  let calendarEntries: CalendarEntry[];

  beforeEach(async () => {
    calendarEntries = [];
    championship = {
      getLastResult: vi.fn().mockName('ChampionshipService.getLastResult'),
      getNextMatch: vi.fn().mockName('ChampionshipService.getNextMatch'),
    };
    const lastResult: MatchInfo = {
      id: 71,
      season: '2026-2027',
      competition: 'Meisterschaft',
      round: 3,
      stage: null,
      title: null,
      label: '3. Runde',
      kickoff: new Date(2026, 8, 19, 15),
      hasTime: true,
      venue: null,
      homeTeam: 'HV TDP Stainz',
      awayTeam: 'SV Gast',
      homeScore: 2,
      awayScore: 1,
      additionalInfo: null,
      goals: [],
    };
    championship.getLastResult.mockReturnValue(of(lastResult));
    championship.getNextMatch.mockReturnValue(of(null));
    cms = {
      getNews: vi.fn().mockName('CmsService.getNews'),
      getMatchReport: vi.fn().mockName('CmsService.getMatchReport'),
      getSingle: vi.fn().mockName('CmsService.getSingle'),
      getCollection: vi.fn().mockName('CmsService.getCollection'),
    };
    cms.getNews.mockReturnValue(of([]));
    cms.getMatchReport.mockReturnValue(of(8));
    cms.getSingle.mockReturnValue(of(null));
    // Team logos (TeamService).
    cms.getCollection.mockReturnValue(of([]));

    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        ...provideTestDependencies(),
        { provide: ChampionshipService, useValue: championship },
        { provide: CmsService, useValue: cms },
        { provide: CalendarService, useValue: { getEntries: () => of(calendarEntries) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads only the newest five news', () => {
    expect(cms.getNews).toHaveBeenCalledWith(5);
  });

  it('links the last result to its match report', () => {
    expect(component.lastResult()?.id).toBe(71);
    expect(cms.getMatchReport).toHaveBeenCalledWith(71);
    expect(component.reportNewsId()).toBe(8);
  });

  describe('announcement', () => {
    const upcoming: CalendarEntry = {
      key: 'termin-1',
      type: 'termin',
      title: 'Weihnachtsfeier',
      start: CalendarUtil.addDays(new Date(), 3),
      hasTime: false,
      end: null,
      location: null,
      description: null,
      link: null,
      category: null,
      icon: 'event',
    };

    const create = (announcement: Announcement | null) => {
      cms.getSingle.mockReturnValue(of(announcement));
      calendarEntries = [upcoming];
      fixture = TestBed.createComponent(HomeComponent);
      fixture.detectChanges();
      return fixture.componentInstance.announcement();
    };

    it('shows the active announcement from Strapi instead of the next date', () => {
      expect(create({ text: ' Training fällt aus ', active: true })).toBe('Training fällt aus');
    });

    it('shows the next calendar date without an active announcement', () => {
      expect(create({ text: 'Alt', active: false })).toMatch(/^Weihnachtsfeier – /);
      expect(create(null)).toMatch(/^Weihnachtsfeier – /);
    });
  });
});
