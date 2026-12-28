import { addressOf, customerKey } from './customer';

describe('customer', () => {
  it('compares names like Strapi: spaces and case ignored', () => {
    expect(customerKey('  MUSTER   gmbh ')).toBe(customerKey('Muster GmbH'));
    expect(customerKey(null)).toBe('');
  });

  it('keeps only the address lines, empty ones as null', () => {
    expect(addressOf({ street: 'Hauptplatz 1', zip: '', name: 'X' } as never)).toEqual({
      addition: null,
      street: 'Hauptplatz 1',
      zip: null,
      city: null,
      country: null,
    });
  });
});
