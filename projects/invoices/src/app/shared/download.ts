/** Saves `blob` as a file named `name` (a link with `download`, clicked). */
export function downloadBlob(document: Document, blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
