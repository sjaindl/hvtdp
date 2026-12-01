import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    service = TestBed.inject(ToastService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a toast and hides it after 3 seconds', async () => {
    service.show('Text kopiert');
    expect(service.toasts().map((toast) => [toast.message, toast.type])).toEqual([
      ['Text kopiert', 'success'],
    ]);

    await vi.advanceTimersByTimeAsync(2999);
    expect(service.toasts().length).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(service.toasts().length).toBe(0);
  });

  it('shows the real error below an error message for 6 seconds', async () => {
    const retry = vi.fn().mockName('retry');
    service.showError(
      'Senden fehlgeschlagen',
      new HttpErrorResponse({ error: 'Voting beendet', status: 400 }),
      'Erneut',
      retry
    );

    const [toast] = service.toasts();
    expect(toast.type).toBe('error');
    expect(toast.message).toBe('Senden fehlgeschlagen');
    expect(toast.detail).toBe('Voting beendet');
    expect(toast.actionLabel).toBe('Erneut');
    toast.action?.();
    expect(retry).toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(3000);
    expect(service.toasts().length).toBe(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(service.toasts().length).toBe(0);
  });

  it('dismisses a single toast and keeps the others', async () => {
    service.show('Eins');
    service.show('Zwei', 'info');
    service.dismiss(service.toasts()[0].id);
    expect(service.toasts().map((toast) => toast.message)).toEqual(['Zwei']);
    await vi.advanceTimersByTimeAsync(3000);
  });
});
