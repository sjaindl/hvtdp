import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { AdminApiService } from '../../admin-api.service';
import { CanteenSnapshot } from '../../admin.model';
import { CanteenService } from '../../canteen.service';
import { CanteenComponent } from './canteen.component';

const snapshot = (): CanteenSnapshot => ({
  version: 1,
  tournament: {
    id: 'tid',
    slug: 'test',
    name: 'Hallenturnier',
    status: 'running',
    currency: 'EUR',
    display: 'amounts',
  },
  teams: [
    { id: 't1', name: 'Alpha' },
    { id: 't2', name: 'Beta' },
  ],
  drinks: [{ id: 'd1', name: 'Bier', price: 4.5, order: 1 }],
  table: [
    { team: 't1', total: 9, drinks: 2, rank: 1 },
    { team: 't2', total: 0, drinks: 0, rank: 2 },
  ],
  bookings: [
    {
      id: 'b1',
      team: 't1',
      drink: 'd1',
      quantity: 2,
      price: 4.5,
      createdAt: '2027-01-16T09:00:00.000Z',
    },
  ],
});

describe('Kantine page', () => {
  let api: AdminApiService;

  const render = async () => {
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    api = TestBed.inject(AdminApiService);
    vi.spyOn(api, 'canteen').mockResolvedValue(snapshot());
    const fixture = TestBed.createComponent(CanteenComponent);
    fixture.componentRef.setInput('id', 'tid');
    await vi.waitFor(() => expect(TestBed.inject(CanteenService).snapshot()).not.toBeNull());
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  };

  const button = (element: HTMLElement, text: string) =>
    [...element.querySelectorAll<HTMLButtonElement>('button')].find((entry) =>
      entry.textContent?.includes(text)
    )!;

  it('books the chosen quantity of a drink for the chosen team', async () => {
    const { fixture, element } = await render();
    const book = vi.spyOn(api, 'book').mockResolvedValue(undefined as never);
    expect(button(element, 'Bier').disabled).toBe(true);

    button(element, 'Beta').click();
    button(element, '3 ×').click();
    await fixture.whenStable();
    expect(button(element, 'Bier').textContent).toMatch(/13,50/);
    button(element, 'Bier').click();
    await fixture.whenStable();
    expect(book).toHaveBeenCalledWith('tid', { team: 't2', drink: 'd1', quantity: 3 });
  });

  it('lists the standings with amounts and cancels a booking after asking', async () => {
    const { element } = await render();
    const first = element.querySelector('section[aria-labelledby="table-title"] li')!.textContent!;
    expect(first).toContain('Alpha');
    expect(first).toContain('2 Getr.');
    expect(first).toMatch(/€\s9,00/);
    const cancel = vi.spyOn(api, 'cancelBooking').mockResolvedValue(undefined as never);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    element.querySelector<HTMLButtonElement>('button[aria-label^="Stornieren"]')!.click();
    expect(cancel).toHaveBeenCalledWith('tid', 'b1');
  });
});
