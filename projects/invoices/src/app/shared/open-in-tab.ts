/**
 * Shows a document (a PDF) in a new tab. The tab is opened right away, before `load` awaits anything, otherwise
 * the browser blocks the popup; it is closed again when `load` returns nothing or fails (the error is rethrown).
 */
export async function openInTab(
  window: Window | null,
  load: () => Promise<Blob | null | undefined>
): Promise<void> {
  const tab = window?.open('', '_blank');
  try {
    const blob = await load();
    if (!blob) {
      tab?.close();
      return;
    }
    const url = URL.createObjectURL(
      blob.type ? blob : new Blob([blob], { type: 'application/pdf' })
    );
    if (tab) tab.location.href = url;
    else window?.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    tab?.close();
    throw error;
  }
}
