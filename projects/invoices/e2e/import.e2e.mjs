// The import page (Maestro can't upload files on web): PDFs generated at run time (fixtures.mjs) are read, reviewed and
// imported as the invoices of the customer "Maestro Import <stamp>". The advanced mode reads with steff-fleet's
// invoice-parser only when INV_SERVICE_URL names it (INV_SERVICE_KEY: its API_TOKEN); the settings are put back.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { APP, SERVICE_FIELDS, cleanupHint, cmsApi, openApp, stamp } from './app.mjs';
import { invoicePdf } from './fixtures.mjs';

const customer = `Maestro Import ${stamp}`;
/**
 * Numbers starting with 9999 can't clash with the app's YYYYMMDDNN, and month 00 keeps them from reading as dated
 * (else Strapi warns that the number's year isn't the invoice date's, depending on the stamp).
 */
const number = (n) => `999900${stamp}${String(n).padStart(2, '0')}`;
const items = (description, cents = 30000) => [{ description, quantity: 1, cents }];

let browser;
let page;
/** The first file, kept for the duplicate case. */
let first;
/** The settings' import service fields before a test changed them (null: unchanged). */
let originalService = null;

before(async () => {
  ({ browser, page } = await openApp());
});

after(async () => {
  if (originalService) {
    const restored = await cmsApi(page, 'invoice-setting', { method: 'PUT', body: JSON.stringify({ data: originalService }) });
    assert.equal(restored.status, 200, 'settings restored');
  }
  await browser?.close();
  cleanupHint();
});

const pdf = async (name, options) => ({
  name,
  mimeType: 'application/pdf',
  buffer: await invoicePdf(browser, { recipient: customer, ...options }),
});

/** Opens a fresh import page, picks the files and waits until all of them are read. */
async function upload(files) {
  await page.goto(`${APP}/#/`);
  await page.goto(`${APP}/#/import`);
  await page.setInputFiles('[data-testid=import-files]', files);
  await page.waitForFunction(
    (count) => {
      const rows = [...document.querySelectorAll('[data-testid=import-row]')];
      return rows.length === count && rows.every((row) => !['waiting', 'reading'].includes(row.dataset.status));
    },
    files.filter((file) => file.name.endsWith('.pdf')).length,
    { timeout: 60_000 }
  );
}

const row = (file) => page.locator(`[data-testid=import-row][data-file="${file}"]`);

async function importSelected(expected) {
  await page.click('[data-testid=import-submit]');
  for (const file of expected) {
    await row(file).locator('xpath=self::*[@data-status="imported"]').waitFor({ timeout: 30_000 });
  }
}

test('one PDF: read, reviewed as a new customer, imported', async () => {
  first = await pdf(`maestro-${stamp}-1.pdf`, { number: number(1), items: items('Bandenwerbung') });
  await upload([first]);
  const r = row(first.name);
  assert.equal(await r.getAttribute('data-status'), 'ready');
  assert.equal(await r.getAttribute('data-selected'), 'true');
  await r.locator('[data-testid=import-toggle]').click();
  assert.equal(await r.locator('[data-testid=import-number]').inputValue(), number(1));
  assert.equal(await r.locator('[data-testid=import-customer]').getAttribute('data-known'), 'false');

  await importSelected([first.name]);

  // The invoice (dated 2024) is in the list under "Alle", marked as imported; the customer exists.
  await page.goto(`${APP}/#/`);
  await page.click('[data-testid=all-years]');
  await page.click(`[data-testid=invoice-list] a[data-number="${number(1)}"]`);
  await page.waitForSelector('[data-testid=imported-from]');
  await page.goto(`${APP}/#/kunden`);
  await page.fill('[data-testid=customer-search]', customer);
  await page.waitForSelector(`[data-testid=customer-list] a[data-name="${customer}"]`);
});

test('the same file again: already imported, not selected', async () => {
  await upload([first]);
  const r = row(first.name);
  assert.equal(await r.getAttribute('data-duplicate'), 'true');
  assert.equal(await r.getAttribute('data-selected'), 'false');
});

test('another invoice to the same recipient: existing customer', async () => {
  const file = await pdf(`maestro-${stamp}-3.pdf`, { number: number(3), items: items('Dressensponsoring') });
  await upload([file]);
  const r = row(file.name);
  await r.locator('[data-testid=import-toggle]').click();
  assert.equal(await r.locator('[data-testid=import-customer]').getAttribute('data-known'), 'true');
});

test('without number: incomplete until the number is filled in', async () => {
  const file = await pdf(`maestro-${stamp}-4.pdf`, { number: null, items: items('Ballspende', 5000) });
  await upload([file]);
  const r = row(file.name);
  assert.equal(await r.getAttribute('data-complete'), 'false');
  assert.equal(await r.locator('[data-testid=import-select]').count(), 0);
  assert.ok((await r.locator('[data-testid=import-problem]').count()) > 0);

  await r.locator('[data-testid=import-number]').fill(number(4));
  await r.locator('xpath=self::*[@data-complete="true"]').waitFor();
  await r.locator('[data-testid=import-select]').check();
  await importSelected([file.name]);
});

test('a batch with the same printed number twice: the second gets a free number', async () => {
  const one = await pdf(`maestro-${stamp}-5a.pdf`, { number: number(5), items: items('Trikots') });
  const two = await pdf(`maestro-${stamp}-5b.pdf`, { number: number(5), items: items('Hosen', 20000) });
  await upload([one, two]);
  assert.equal(await row(one.name).locator('[data-testid=import-number]').count(), 0); // collapsed: nothing to fix
  const second = row(two.name);
  assert.equal(await second.locator('[data-testid=import-number]').inputValue(), number(6));
  assert.equal(await second.locator('[data-testid=import-note]', { hasText: 'mehrfach' }).count(), 1);

  await importSelected([one.name, two.name]);
});

test('files that are no PDF/Word are skipped, the others read', async () => {
  const file = await pdf(`maestro-${stamp}-7.pdf`, { number: number(7), items: items('Platzmiete') });
  await upload([file, { name: `notiz-${stamp}.txt`, mimeType: 'text/plain', buffer: Buffer.from('keine Rechnung') }]);
  assert.match(await page.locator('[data-testid=import-skipped]').innerText(), new RegExp(`notiz-${stamp}\\.txt`));
  assert.equal(await row(file.name).getAttribute('data-status'), 'ready');

  // "Alle entfernen" asks (a row isn't imported) and discards the list and the skipped files.
  const [dialog] = await Promise.all([page.waitForEvent('dialog'), page.click('[data-testid=import-remove-all]')]);
  assert.match(dialog.message(), /1 noch nicht importierte Rechnung geht verloren/);
  await page.locator('[data-testid=import-row]').first().waitFor({ state: 'detached' });
  assert.equal(await page.locator('[data-testid=import-skipped]').count(), 0);
  assert.ok(await page.locator('[data-testid=import-files]').isEnabled());
});

test('the Standard / Erweitert switch shows only with the import service switched on', async (t) => {
  const { body } = await cmsApi(page, 'invoice-setting');
  if (body.data.importServiceEnabled) return t.skip('the import service is switched on in these settings');
  await page.goto(`${APP}/#/`);
  await page.goto(`${APP}/#/import`);
  await page.waitForSelector('[data-testid=import-files]');
  assert.equal(await page.locator('[data-testid=import-mode]').count(), 0);
});

test('advanced: the import service reads the PDF (OCR + LLM)', { skip: !process.env.INV_SERVICE_URL && 'INV_SERVICE_URL not set' }, async () => {
  const { body } = await cmsApi(page, 'invoice-setting');
  originalService = Object.fromEntries(SERVICE_FIELDS.map((key) => [key, body.data[key]]));
  const data = { importServiceEnabled: true, importServiceUrl: process.env.INV_SERVICE_URL, importServiceProvider: process.env.INV_SERVICE_PROVIDER ?? null };
  // A key only where none is stored, removed again afterwards (a stored one can't be put back).
  if (process.env.INV_SERVICE_KEY && !body.data.importServiceKeySet) {
    data.importServiceKey = process.env.INV_SERVICE_KEY;
    originalService.importServiceKey = null;
  }
  assert.equal((await cmsApi(page, 'invoice-setting', { method: 'PUT', body: JSON.stringify({ data }) })).status, 200);

  await page.goto(`${APP}/#/`);
  await page.goto(`${APP}/#/import`);
  const advanced = page.locator('[data-testid=import-mode-advanced]');
  await advanced.waitFor();
  assert.ok(await advanced.isEnabled(), await page.locator('[data-testid=import-service-message]').innerText().catch(() => ''));
  await advanced.click();
  const file = await pdf(`maestro-${stamp}-9.pdf`, { number: number(9), items: items('Werbetafel', 45000) });
  await page.setInputFiles('[data-testid=import-files]', [file]);
  const r = row(file.name);
  await r.locator('xpath=self::*[@data-status="ready" or @data-status="failed"]').waitFor({ timeout: 360_000 });
  assert.equal(await r.getAttribute('data-status'), 'ready');
  assert.match(await r.locator('[data-testid=import-read-by]').innerText(), /^Erweitert/);
  // A selected row is collapsed (nothing to fix).
  if ((await r.getAttribute('data-selected')) === 'true') await r.locator('[data-testid=import-toggle]').click();
  assert.equal(await r.locator('[data-testid=import-number]').inputValue(), number(9));
  assert.equal(await r.locator('[id^=r-name-]').inputValue(), customer);
  assert.equal(await r.locator('[id^=desc-]').first().inputValue(), 'Werbetafel');
});
