import { CdkDragEnd } from '@angular/cdk/drag-drop';
import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { Match } from '../../../../tournament/tournament.model';
import { fixtureMatch, fixtureSnapshot } from '../../../../tournament/testing/snapshot.fixture';
import { AdminApiService } from '../../../admin-api.service';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { KnockoutEditorComponent } from './knockout-editor.component';

const semi = (id: string, overrides: Partial<Match> = {}): Match =>
  fixtureMatch({
    id,
    key: id,
    stage: 'ko',
    group: null,
    round: 1,
    slot: Number(id.at(-1)),
    roundName: 'Halbfinale',
    label: `Halbfinale ${id.at(-1)}`,
    ...overrides,
  });

describe('KnockoutEditorComponent', () => {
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
    const fixture = TestBed.createComponent(KnockoutEditorComponent);
    fixture.componentRef.setInput(
      'stage',
      snapshot.stages.find((stage) => stage.id === 'ko')
    );
    await fixture.whenStable();
    return {
      component: fixture.componentInstance,
      element: fixture.nativeElement as HTMLElement,
      fixture,
      store,
    };
  }

  it('swaps the slot it is dropped on', async () => {
    const { component } = await render([semi('KO-1-1'), semi('KO-1-2')]);
    const swap = vi.spyOn(api, 'knockoutSwap').mockResolvedValue(undefined as never);
    const target = document.createElement('button');
    target.setAttribute('data-slot', 'KO-1-2:away');
    vi.spyOn(document, 'elementsFromPoint').mockReturnValue([target, document.body]);
    const event = {
      dropPoint: { x: 1, y: 1 },
      source: { reset: vi.fn() },
    } as unknown as CdkDragEnd;

    await component.slots.swap.ended('KO-1-1:home', event);
    expect(swap).toHaveBeenCalledWith(
      'tid',
      { match: 'KO-1-1', side: 'home' },
      { match: 'KO-1-2', side: 'away' }
    );
  });

  it('locks the slots of started matches and marks changed ones', async () => {
    const { element } = await render([
      semi('KO-1-1', { status: 'live' }),
      semi('KO-1-2', { home: { team: 't3', label: 'Ersatz', manual: true } }),
    ]);
    const slots = [...element.querySelectorAll('[data-slot]')].map((slot) =>
      slot.getAttribute('data-slot')
    );
    expect(slots).toEqual(['KO-1-2:home', 'KO-1-2:away']);
    expect(element.textContent).toContain('manuell');
  });

  it('gives the open slot a Freilos', async () => {
    const { component } = await render([semi('KO-1-1'), semi('KO-1-2')]);
    const set = vi.spyOn(api, 'knockoutSet').mockResolvedValue({ ok: true } as never);
    component.slots.open({ match: 'KO-1-2', side: 'home' });
    component.slots.setBye();
    await vi.waitFor(() => expect(component.slots.editing()).toBeNull());
    expect(set).toHaveBeenCalledWith('tid', { match: 'KO-1-2', side: 'home' }, 'bye');
  });

  it('only swaps slots of the same round', async () => {
    const final = semi('KO-2-1', { round: 2, roundName: 'Finale', label: 'Finale' });
    const { component } = await render([semi('KO-1-1'), semi('KO-1-2'), final]);
    const swap = vi.spyOn(api, 'knockoutSwap').mockResolvedValue(undefined as never);
    const target = document.createElement('button');
    target.setAttribute('data-slot', 'KO-2-1:home');
    vi.spyOn(document, 'elementsFromPoint').mockReturnValue([target, document.body]);
    const event = {
      dropPoint: { x: 1, y: 1 },
      source: { reset: vi.fn() },
    } as unknown as CdkDragEnd;

    await component.slots.swap.ended('KO-1-1:home', event);
    expect(swap).not.toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve));
    await component.slots.swap.pick('KO-1-1:home');
    await component.slots.swap.pick('KO-2-1:home');
    expect(swap).not.toHaveBeenCalled();
    expect(component.slots.swap.picked()).toBe('KO-2-1:home');
  });

  it('swaps slots between the placement games of a round, but not with the main bracket', async () => {
    const placement = (id: string, place: number) =>
      semi(id, {
        round: 2,
        place,
        roundName: `Spiel um Platz ${place}`,
        label: `Spiel um Platz ${place}`,
      });
    const final = semi('KO-2-1', { round: 2, roundName: 'Finale', label: 'Finale' });
    const { component } = await render([placement('KO-P5', 5), placement('KO-P7', 7), final]);
    const swap = vi.spyOn(api, 'knockoutSwap').mockResolvedValue(undefined as never);
    await component.slots.swap.pick('KO-2-1:home');
    await component.slots.swap.pick('KO-P5:away');
    expect(swap).not.toHaveBeenCalled();
    await component.slots.swap.pick('KO-P7:home');
    expect(swap).toHaveBeenCalledWith(
      'tid',
      { match: 'KO-P5', side: 'away' },
      { match: 'KO-P7', side: 'home' }
    );
  });

  it('closes the sheet and drops the pick when the match starts elsewhere', async () => {
    const { component, fixture, store } = await render([semi('KO-1-1'), semi('KO-1-2')]);
    component.slots.open({ match: 'KO-1-1', side: 'home' });
    await component.slots.swap.pick('KO-1-1:away');
    const snapshot = store.snapshot()!;
    store.snapshot.set({
      ...snapshot,
      matches: snapshot.matches.map((match) =>
        match.id === 'KO-1-1' ? { ...match, status: 'live' } : match
      ),
    });
    await fixture.whenStable();
    expect(component.slots.editing()).toBeNull();
    expect(component.slots.swap.picked()).toBeNull();
  });

  it('marks the teams of the other slots of the round as taken', async () => {
    const { component } = await render([
      semi('KO-1-1', {
        home: { team: 't1', label: 'Team 1' },
        away: { team: 't2', label: 'Team 2' },
      }),
      semi('KO-1-2', {
        home: { team: 't3', label: 'Team 3' },
        away: { team: null, label: '2. Gruppe A' },
      }),
    ]);
    component.slots.open({ match: 'KO-1-1', side: 'home' });
    expect(component.taken()).toEqual(['t2', 't3']);
  });
});
