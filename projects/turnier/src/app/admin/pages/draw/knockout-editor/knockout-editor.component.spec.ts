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
    return { component: fixture.componentInstance, element: fixture.nativeElement as HTMLElement };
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

    await component.swap.ended('KO-1-1:home', event);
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
    component.open(component.rounds()[0].matches[1], 'home');
    component.setBye();
    await vi.waitFor(() => expect(component.editing()).toBeNull());
    expect(set).toHaveBeenCalledWith('tid', { match: 'KO-1-2', side: 'home' }, 'bye');
  });
});
