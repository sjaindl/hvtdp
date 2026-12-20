import { CdkDragEnd } from '@angular/cdk/drag-drop';
import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { fixtureSnapshot } from '../../../tournament/testing/snapshot.fixture';
import { AdminApiService } from '../../admin-api.service';
import { AdminTournamentService } from '../../admin-tournament.service';
import { AdminDrawComponent } from './admin-draw.component';

describe('AdminDrawComponent drag and drop', () => {
  let component: AdminDrawComponent;
  let swap: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    const store = TestBed.inject(AdminTournamentService);
    store.open('tid');
    vi.spyOn(store, 'load').mockResolvedValue();
    swap = vi
      .spyOn(TestBed.inject(AdminApiService), 'drawSwap')
      .mockResolvedValue(undefined as never);
    component = TestBed.runInInjectionContext(() => new AdminDrawComponent());
  });

  /** The page below the drop point: the dropped team itself on top, then `team` (or nothing). */
  const dropOn = (team: string | null) => {
    const element = (id: string) => {
      const node = document.createElement('button');
      node.dataset['team'] = id;
      return node;
    };
    vi.spyOn(document, 'elementsFromPoint').mockReturnValue([
      element('t1'),
      ...(team ? [element(team)] : []),
      document.body,
    ]);
    const reset = vi.fn();
    const event = { dropPoint: { x: 10, y: 10 }, source: { reset } } as unknown as CdkDragEnd;
    return { event, reset };
  };

  it('swaps the dragged team with the team it is dropped on', async () => {
    const { event, reset } = dropOn('t3');
    component.swap.started('t1');
    await component.swap.ended('t1', event);
    expect(reset).toHaveBeenCalled();
    expect(swap).toHaveBeenCalledWith('tid', 't1', 't3');
    expect(component.swap.dragging()).toBeNull();
  });

  it('does nothing when dropped beside the teams, and the closing click picks nothing', async () => {
    const { event } = dropOn(null);
    await component.swap.ended('t1', event);
    expect(swap).not.toHaveBeenCalled();
    await component.swap.pick('t1');
    expect(component.swap.picked()).toBeNull();
  });
});

describe('AdminDrawComponent editable stages', () => {
  function editable(stages: (snapshot: ReturnType<typeof fixtureSnapshot>) => void) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    const store = TestBed.inject(AdminTournamentService);
    const snapshot = fixtureSnapshot();
    stages(snapshot);
    store.snapshot.set({
      ...snapshot,
      teams: snapshot.teams.map((team) => ({ ...team, contact: null })),
    });
    const component = TestBed.runInInjectionContext(() => new AdminDrawComponent());
    return component.editableStages().map((stage) => stage.id);
  }

  it('offers every KO stage, also the only stage of a KO tournament', () => {
    expect(editable(() => {})).toEqual(['ko']);
    expect(editable((snapshot) => (snapshot.stages = snapshot.stages.slice(1)))).toEqual(['ko']);
  });

  it('offers a group stage only with places to change', () => {
    const second = (places: boolean) => (snapshot: ReturnType<typeof fixtureSnapshot>) => {
      const [groups, ko] = snapshot.stages;
      const group = {
        ...groups.groups[0],
        id: 'gZ',
        places: places ? [{ team: null, label: '1. Gruppe A' }] : undefined,
      };
      snapshot.stages = [groups, { ...groups, id: 'zr', groups: [group] }, ko];
    };
    expect(editable(second(true))).toEqual(['zr', 'ko']);
    expect(editable(second(false))).toEqual(['ko']);
  });
});
