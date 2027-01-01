import { mailError, mailRefusal, recipients } from './mail';

describe('info mail', () => {
  it('splits the addresses and checks them like Strapi', () => {
    expect(recipients(' a@x.at; b@y.at,c@z.at ')).toEqual(['a@x.at', 'b@y.at', 'c@z.at']);
    expect(recipients(null)).toEqual([]);
    expect(recipients('a@x.at, a@x.at; A@X.at b@y.at')).toEqual(['a@x.at', 'b@y.at']);
    expect(mailRefusal({ infoMailEnabled: false, infoMailTo: '"x"@evil.com' })).toMatch(/keine E-Mail-Adresse/);
    const many = Array.from({ length: 11 }, (_, i) => `k${i}@verein.example`).join(', ');
    expect(mailRefusal({ infoMailEnabled: true, infoMailTo: many })).toMatch(/höchstens 10/);
    expect(mailRefusal({ infoMailEnabled: false, infoMailTo: '' })).toBeNull();
    expect(mailRefusal({ infoMailEnabled: true, infoMailTo: ' ' })).toMatch(/mindestens eine/);
    expect(mailRefusal({ infoMailEnabled: true, infoMailTo: 'a@x.at, kassa' })).toMatch(/„kassa“/);
    expect(mailRefusal({ infoMailEnabled: true, infoMailTo: 'a@x.at' })).toBeNull();
  });

  it('names a reason for a mail that was not sent', () => {
    expect(mailError({ sent: false, error: null })).toBe('Grund unbekannt');
    expect(mailError({ sent: false, error: 'Kein Mailserver' })).toBe('Kein Mailserver');
  });
});
