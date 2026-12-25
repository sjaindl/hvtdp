import { CdkDragEnd } from '@angular/cdk/drag-drop';
import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { Match, Stage } from '../../../../tournament/tournament.model';
import { fixtureMatch, fixtureSnapshot } from '../../../../tournament/testing/snapshot.fixture';
import { AdminApiService } from '../../../admin-api.service';
import { AdminTournamentService } from '../../../admin-tournament.service';
import { GroupPlacesEditorComponent } from './group-places-editor.component';

const group = (id: string, name: string, labels: string[]) => ({
  id,
  name,
  complete: false,
  rows: [],
  placeholders: labels,
  places: labels.map((label) => ({ team: null, label })),
});

const zwischenrunde: Stage = {
  id: 'z',
  name: 'Zwischenrunde',
  type: 'groups',
  order: 2,
  groupCount: 2,
  doubleRoundRobin: false,
  advancePerGroup: 1,
  advanceBest: 0,
  placements: [],
  placementMode: 'bracket',
  draw: null,
  groups: [
    group('gC', 'Gruppe C', ['1. Gruppe A', '2. Gruppe B']),
    group('gD', 'Gruppe D', ['1. Gruppe B', '2. Gruppe A']),
  ],
  best: null,
};

describe('GroupPlacesEditorComponent', () => {
  let api: AdminApiService;

  async function render(matches: Match[] = [fixtureMatch({ id: 'z1', stage: 'z', group: 'gC' })]) {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    const store = TestBed.inject(AdminTournamentService);
    store.open('tid');
    vi.spyOn(store, 'load').mockResolvedValue();
    api = TestBed.inject(AdminApiService);
    const snapshot = fixtureSnapshot();
    store.snapshot.set({
      ...snapshot,
      stages: [...snapshot.stages, zwischenrunde],
      matches,
      teams: snapshot.teams.map((team) => ({ ...team, contact: null })),
    });
    const fixture = TestBed.createComponent(GroupPlacesEditorComponent);
    fixture.componentRef.setInput('stage', zwischenrunde);
    await fixture.whenStable();
    return { component: fixture.componentInstance, element: fixture.nativeElement as HTMLElement };
  }

  it('swaps the place it is dropped on, across groups', async () => {
    const { component, element } = await render();
    expect(element.querySelectorAll('[data-place]').length).toBe(4);
    const swap = vi.spyOn(api, 'groupSwap').mockResolvedValue(undefined as never);
    const target = document.createElement('button');
    target.setAttribute('data-place', 'gD:1');
    vi.spyOn(document, 'elementsFromPoint').mockReturnValue([target, document.body]);
    const event = {
      dropPoint: { x: 1, y: 1 },
      source: { reset: vi.fn() },
    } as unknown as CdkDragEnd;

    await component.slots.swap.ended('gC:0', event);
    expect(swap).toHaveBeenCalledWith('tid', { group: 'gC', index: 0 }, { group: 'gD', index: 1 });
  });

  it('locks every place once a match of the stage has started', async () => {
    const { component, element } = await render([
      fixtureMatch({ id: 'z1', stage: 'z', group: 'gC', status: 'live' }),
    ]);
    expect(component.locked()).toBe(true);
    expect(element.querySelectorAll('[data-place]').length).toBe(0);
    expect(element.textContent).toContain('hat begonnen');
  });

  it('gives the open place a Freilos', async () => {
    const { component } = await render();
    const set = vi.spyOn(api, 'groupPlace').mockResolvedValue({ ok: true } as never);
    component.slots.open({ group: 'gD', index: 0 });
    component.slots.setBye();
    await vi.waitFor(() => expect(component.slots.editing()).toBeNull());
    expect(set).toHaveBeenCalledWith('tid', { group: 'gD', index: 0 }, 'bye');
  });
});
