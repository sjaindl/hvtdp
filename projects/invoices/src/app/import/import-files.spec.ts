import { ImportInvoice } from '../shared/invoice.model';
import { freeNumber, groupFiles, problems, uniqueNumbers } from './import-files';

const file = (name: string) => new File(['x'], name);

const invoice = (number: string): ImportInvoice => ({
  number,
  date: '2022-02-03',
  serviceDate: null,
  subject: 'Sponsoring',
  salutation: '',
  intro: '',
  paymentTerms: '',
  customer: null,
  paymentTerm: null,
  recipient: { name: 'Muster GmbH' },
  items: [{ description: 'Sponsoring', quantity: 1, unitPrice: 300 }],
  state: 'paid',
  paidAt: '2022-02-03',
});

describe('import files', () => {
  it('groups twins by name, PDF first, and skips lock files and other formats', () => {
    const { groups, skipped } = groupFiles([
      file('2026_10_19_01.docx'),
      file('2026_10_19_01.pdf'),
      file('2026_10_19_02'),
      file('~$26_10_19_01.docx'),
      file('2025_04_11_01.pages'),
      file('.DS_Store'),
      file('2024_01_01_01.PDF'),
      file('Rechnung 2022.03'),
      file('Rechnung 2022.03.docx'),
    ]);
    expect(groups.map((group) => [group.file.name, group.alternatives.map((f) => f.name)])).toEqual(
      [
        ['2024_01_01_01.PDF', []],
        ['2026_10_19_01.pdf', ['2026_10_19_01.docx']],
        ['2026_10_19_02', []],
        ['Rechnung 2022.03', ['Rechnung 2022.03.docx']],
      ]
    );
    expect(skipped.map((f) => f.name)).toEqual([
      '~$26_10_19_01.docx',
      '2025_04_11_01.pages',
      '.DS_Store',
    ]);
  });

  it('counts the trailing digits up to a free number', () => {
    expect(freeNumber('2022020001', ['2022020001', '2022020002'])).toBe('2022020003');
    expect(freeNumber('RE-2025/17', ['RE-2025/17'])).toBe('RE-2025/18');
    expect(freeNumber('A', ['A'])).toBe('A-2');
  });

  it('makes numbers unique within a batch, the first one keeps its number', () => {
    const [first, second, third, other] = [
      invoice('2022020001'),
      invoice('2022020001'),
      invoice('2022020001'),
      invoice('2022030004'),
    ];
    const changed = uniqueNumbers([first, second, third, other]);
    expect([first, second, third, other].map((i) => i.number)).toEqual([
      '2022020001',
      '2022020002',
      '2022020003',
      '2022030004',
    ]);
    expect([...changed.values()]).toEqual(['2022020001', '2022020001']);
  });

  it('compares numbers without surrounding spaces and keeps numbers taken before', () => {
    const [first, second] = [invoice('2022020001 '), invoice('2022020001')];
    uniqueNumbers([first, second]);
    expect(second.number).toBe('2022020002');

    const later = invoice('2023010001');
    const changed = uniqueNumbers([later], ['2023010001']);
    expect(later.number).toBe('2023010002');
    expect(changed.get(later)).toBe('2023010001');
  });

  it('lists what keeps an invoice from being imported', () => {
    expect(problems(invoice('1'))).toEqual([]);
    expect(problems(null)).toHaveLength(1);
    const empty = { ...invoice(' '), date: '', recipient: { name: '' }, items: [] };
    expect(problems(empty)).toEqual([
      'Rechnungsnummer fehlt.',
      'Rechnungsdatum fehlt.',
      'Empfänger fehlt.',
      'Positionen fehlen.',
    ]);
    const blank = invoice('1');
    blank.items.push({ description: ' ', quantity: 1, unitPrice: 0 });
    expect(problems(blank)).toEqual(['Jede Position braucht eine Beschreibung.']);
  });
});
