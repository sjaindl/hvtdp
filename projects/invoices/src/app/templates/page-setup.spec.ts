import { DEFAULT_PAGE, clampPage } from './page-setup';

describe('clampPage', () => {
  it('keeps the page within the limits and fills empty fields with their default', () => {
    const page = clampPage({
      ...DEFAULT_PAGE,
      top: 100,
      left: 1,
      footer: 0,
      size: null as unknown as number,
      right: Number.NaN,
    });
    expect(page).toEqual({ ...DEFAULT_PAGE, top: 60, left: 5, footer: 0, size: 10, right: 20 });
  });
});
