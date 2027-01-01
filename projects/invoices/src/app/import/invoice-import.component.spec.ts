import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { provideTestDependencies } from '@hvtdp/testing';
import { ImportApiService } from '../shared/import-api.service';
import { ImportMode, ImportResult } from '../shared/import.model';
import { InvoiceImportComponent } from './invoice-import.component';

const result = (number: string, mode: ImportMode = 'standard'): ImportResult =>
  ({
    hash: number,
    name: `${number}.pdf`,
    mode,
    service: null,
    invoice: {
      number,
      date: '2024-12-01',
      recipient: { name: 'Muster GmbH', street: 'Weg 1', zip: '8010', city: 'Graz' },
      items: [{ description: 'Sponsoring', quantity: 1, unit: null, unitPrice: 100 }],
    },
    total: 100,
    errors: [],
    warnings: [],
    duplicate: null,
    customer: null,
  }) as unknown as ImportResult;

const unreachable = () =>
  new HttpErrorResponse({
    status: 503,
    error: { error: { message: 'Import-Dienst nicht erreichbar (keine Antwort).' } },
  });

describe('InvoiceImportComponent', () => {
  let parseImport: ReturnType<typeof vi.fn>;
  let importServiceStatus: ReturnType<typeof vi.fn>;
  let component: InvoiceImportComponent;

  beforeEach(async () => {
    parseImport = vi.fn();
    importServiceStatus = vi
      .fn()
      .mockResolvedValue({ enabled: true, available: true, message: null });
    TestBed.configureTestingModule({
      providers: [
        provideTestDependencies(),
        {
          provide: ImportApiService,
          useValue: { parse: parseImport, serviceStatus: importServiceStatus },
        },
      ],
    });
    component = TestBed.runInInjectionContext(() => new InvoiceImportComponent());
    await vi.waitFor(() => expect(component.advancedAvailable()).toBe(true));
  });

  const pdf = (name: string) => new File(['%PDF'], name, { type: 'application/pdf' });

  it('keeps the standard result and its corrections when reading advanced fails', async () => {
    parseImport.mockResolvedValueOnce(result('2024120101'));
    await component.add([pdf('a.pdf')]);
    const [row] = component.rows();
    row.invoice!.recipient.name = 'Muster GmbH (korrigiert)';

    parseImport.mockRejectedValueOnce(
      new HttpErrorResponse({ status: 502, error: { error: { message: 'LLM failed' } } })
    );
    await component.readAdvanced(row);
    expect(row.mode).toBe('standard');
    expect(row.status).toBe('ready');
    expect(row.invoice!.recipient.name).toBe('Muster GmbH (korrigiert)');
    expect(row.notes.at(-1)).toMatch(/^Erweitert lesen fehlgeschlagen: .*LLM failed/);

    parseImport.mockResolvedValueOnce(result('2024120102', 'advanced'));
    await component.readAdvanced(row);
    expect(row.mode).toBe('advanced');
    expect(row.invoice!.number).toBe('2024120102');
  });

  it('reads the rest of a batch the standard way once the service stops answering', async () => {
    component.mode.set('advanced');
    parseImport.mockRejectedValueOnce(unreachable()).mockResolvedValue(result('2024120103'));
    importServiceStatus.mockResolvedValue({ enabled: true, available: false, message: 'weg' });
    // a.pdf has a Word twin: it isn't sent to the unreachable service as well.
    await component.add([pdf('a.pdf'), new File(['x'], 'a.docx'), pdf('b.pdf')]);

    expect(parseImport.mock.calls.map(([file, mode]) => [file.name, mode])).toEqual([
      ['a.pdf', 'advanced'],
      ['b.pdf', 'standard'],
    ]);
    const [a, b] = component.rows();
    expect(a.status).toBe('failed');
    expect(b.status).toBe('ready');
    expect(component.mode()).toBe('standard');
  });
});
