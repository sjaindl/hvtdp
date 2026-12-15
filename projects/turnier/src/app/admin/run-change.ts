import { WritableSignal } from '@angular/core';

import { ToastService } from '@hvtdp/ui/toast/toast.service';

export interface ChangeOptions {
  /** Toast after the change was saved. */
  success?: string;
  /** May handle an error itself (e.g. mark form fields) and return the text for the toast instead. */
  onError?: (error: unknown) => string | null;
  /** Called once the change is saved (true) or failed (false), before the reload. */
  settled?: (ok: boolean) => void;
}

/**
 * Runs a change and reloads the snapshot; `busy` lasts until a snapshot loaded after the change is there (not
 * one that was already loading), so no second tap computes from the old one. Errors are shown as a toast with
 * the server's message (e.g. "Es sind noch nicht alle Lose gezogen."). Shared by the admin and the Kantine.
 * Returns the action's result, or null when it failed.
 */
export async function runChange<T>(
  target: { busy: WritableSignal<boolean>; toast: ToastService; reload: () => Promise<void> },
  action: () => Promise<T>,
  options: ChangeOptions = {}
): Promise<{ result: T } | null> {
  target.busy.set(true);
  try {
    const result = await action();
    options.settled?.(true);
    if (options.success) target.toast.show(options.success);
    return { result };
  } catch (error) {
    options.settled?.(false);
    target.toast.showError('Das hat nicht geklappt.', options.onError?.(error) ?? error);
    return null;
  } finally {
    await target.reload();
    target.busy.set(false);
  }
}
