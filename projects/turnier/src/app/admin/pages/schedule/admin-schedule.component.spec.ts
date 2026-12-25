import { CdkDragEnd } from '@angular/cdk/drag-drop';
import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { Match } from '../../../tournament/tournament.model';
import { fixtureMatch, fixtureSnapshot } from '../../../tournament/testing/snapshot.fixture';
import { AdminApiService } from '../../admin-api.service';
import { AdminTournamentService } from '../../admin-tournament.service';
import { AdminScheduleComponent } from './admin-schedule.component';

const match = (id: string, minute: number, overrides: Partial<Match> = {}): Match =>
  fixtureMatch({
    id,
    key: id,
    scheduledAt: new Date(Date.UTC(2027, 0, 16, 8, minute)).toISOString(),
    field: 'Feld 1',
    status: 'scheduled',
    ...overrides,
  });

describe('AdminScheduleComponent', () => {
  let api: AdminApiService;

  async function render(matches: Match[]) {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    const store = TestBed.inject(AdminTournamentService);
    store.open('tid');
    vi.spyOn(store, 'load').mockResolvedValue();
    api = TestBed.inject(AdminApiService);
    const snapshot = fixtureSnapshot();
    snapshot.matches = matches;
    store.snapshot.set({
      ...snapshot,
      teams: snapshot.teams.map((team) => ({ ...team, contact: null })),
    });
    const fixture = TestBed.createComponent(AdminScheduleComponent);
    await fixture.whenStable();
    return {
      fixture,
      component: fixture.componentInstance,
      element: fixture.nativeElement as HTMLElement,
    };
  }

  it('swaps the match it is dropped on', async () => {
    const { component } = await render([match('m1', 0), match('m2', 12)]);
    const swap = vi.spyOn(api, 'matchSwap').mockResolvedValue(undefined as never);
    const target = document.createElement('li');
    target.setAttribute('data-match', 'm2');
    vi.spyOn(document, 'elementsFromPoint').mockReturnValue([target, document.body]);
    const event = {
      dropPoint: { x: 1, y: 1 },
      source: { reset: vi.fn() },
    } as unknown as CdkDragEnd;

    await component.order.ended('m1', event);
    expect(swap).toHaveBeenCalledWith('tid', 'm1', 'm2');
  });

  it('swaps nothing when handles are only tapped', async () => {
    const { element, fixture } = await render([match('m1', 0), match('m2', 12)]);
    const swap = vi.spyOn(api, 'matchSwap').mockResolvedValue(undefined as never);
    const handles = element.querySelectorAll<HTMLElement>('[cdkDragHandle]');
    for (const handle of [handles[0], handles[1], handles[0]])
      handle.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await fixture.whenStable();
    expect(swap).not.toHaveBeenCalled();
  });

  it('swaps two matches whose handles are activated by keyboard', async () => {
    const { element, fixture } = await render([match('m1', 0), match('m2', 12)]);
    const swap = vi.spyOn(api, 'matchSwap').mockResolvedValue(undefined as never);
    const handles = element.querySelectorAll<HTMLButtonElement>('button[cdkDragHandle]');
    handles[0].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    await fixture.whenStable();
    expect(handles[0].getAttribute('aria-pressed')).toBe('true');
    expect(handles[1].getAttribute('aria-label')).toContain('tauschen');
    handles[1].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    await fixture.whenStable();
    expect(swap).toHaveBeenCalledWith('tid', 'm1', 'm2');
  });

  it('leaves out the handle column when no match can be swapped', async () => {
    const { component, element } = await render([
      match('m1', 0, { status: 'finished', homeScore: 1, awayScore: 0 }),
    ]);
    expect(component.anySwappable()).toBe(false);
    expect(component.columns()).not.toContain('40px');
    expect(element.querySelector('li')!.children.length).toBe(5);
  });

  it('leaves started matches out of the swap', async () => {
    const { component, element } = await render([
      match('m1', 0, { status: 'finished', homeScore: 1, awayScore: 0 }),
      match('m2', 12, { status: 'live' }),
      match('m3', 24),
    ]);
    const rows = [...element.querySelectorAll('[data-match]')].map((row) =>
      row.getAttribute('data-match')
    );
    expect(rows).toEqual(['m3']);
    expect(element.querySelectorAll('[cdkDragHandle]').length).toBe(1);
    expect(component.swappable('m2')).toBe(false);
  });
});
