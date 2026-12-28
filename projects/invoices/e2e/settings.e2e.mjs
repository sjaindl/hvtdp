// Einstellungen with what Maestro can't do on web: the native <select>s (default payment term, counter reset), and
// issuing an invoice with another number scheme and downloading its PDF. The settings are put back as they were
// afterwards.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { APP, cleanupHint, openApp, stamp } from './app.mjs';

const CMS = process.env.INV_CMS_URL ?? 'http://localhost:1338';

let browser;
let page;
let original;

/** A request to the invoices Strapi with the page's login. */
const api = (path, init = {}) =>
  page.evaluate(
    async ({ url, init }) => {
      const { jwt } = JSON.parse(localStorage.getItem('hvtdp-invoices-session'));
      const response = await fetch(url, {
        ...init,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
      });
      return { status: response.status, body: await response.json() };
    },
    { url: `${CMS}/api/${path}`, init }
  );

const openSettings = async () => {
  await page.goto(`${APP}/#/einstellungen`);
  await page.waitForSelector('[data-testid=save-settings]:enabled');
};

const save = async () => {
  await page.click('[data-testid=save-settings]');
  await page.waitForSelector('[data-testid=save-settings]:enabled');
};

before(async () => {
  ({ browser, page } = await openApp());
  const { body } = await api('invoice-setting?populate[paymentTerm]=true');
  original = body.data;
});

after(async () => {
  if (original) {
    const { numberPattern, numberReset, fileNamePattern, paymentTerm } = original;
    const restored = await api('invoice-setting', {
      method: 'PUT',
      body: JSON.stringify({ data: { numberPattern, numberReset, fileNamePattern, paymentTerm: paymentTerm?.documentId ?? null } }),
    });
    assert.equal(restored.status, 200, 'settings restored');
  }
  await browser?.close();
  cleanupHint();
});

test('the default payment term is saved', async () => {
  await openSettings();
  const select = page.locator('[data-testid=settings-payment-term]');
  const options = await select.locator('option').evaluateAll((nodes) => nodes.map((node) => node.textContent.trim()));
  const other = options.find((label) => label !== 'Keine' && label !== original.paymentTerm?.name);
  assert.ok(other, 'a second payment term (scripts/setup.js creates two)');
  await select.selectOption({ label: other });
  await save();
  await openSettings();
  assert.equal((await select.locator('option:checked').innerText()).trim(), other);
});

test('a picked reset survives editing the pattern; spaces around it are ignored', async () => {
  await openSettings();
  const pattern = page.locator('[data-testid=settings-number-pattern]');
  const reset = page.locator('[data-testid=settings-number-reset]');
  await pattern.fill('{JJJJ}{MM}{TT}{NN}');
  await reset.selectOption({ label: 'Jedes Jahr' });
  // A typo takes the year away: only "never" is left, until the year is back.
  await pattern.fill('{JJJ}{MM}{TT}{NN}');
  assert.equal(await reset.getAttribute('data-value'), 'never');
  await pattern.fill('{JJJJ}{MM}{TT}{NN}');
  assert.equal(await reset.getAttribute('data-value'), 'yearly');

  await pattern.fill(' {JJJJ}{MM}{TT}{NN} ');
  assert.equal(await page.locator('[data-testid=settings-number-problem]').count(), 0);
  assert.match(await page.locator('[data-testid=settings-number-example]').innerText(), /^\d{8}01$/);
});

test('a reset the pattern lacks the date parts for is disabled; another scheme numbers new invoices', async () => {
  await openSettings();
  await page.fill('[data-testid=settings-number-pattern]', 'MAESTRO-{JJJJ}-{NNN}');
  await page.fill('[data-testid=settings-file-pattern]', 'Maestro_{JJJJ}_{NNN}');
  const reset = page.locator('[data-testid=settings-number-reset]');
  assert.equal(await reset.getAttribute('data-value'), 'yearly');
  assert.ok(await reset.locator('option', { hasText: 'Jeden Tag' }).isDisabled());
  await reset.selectOption({ label: 'Nie (fortlaufend)' });
  assert.equal(await reset.getAttribute('data-value'), 'never');
  assert.match(await page.locator('[data-testid=settings-number-example]').innerText(), /^MAESTRO-\d{4}-001$/);
  assert.match(await page.locator('[data-testid=settings-file-example]').innerText(), /^Maestro_\d{4}_001\.pdf$/);
  await save();

  // Strapi refuses a scheme the page would refuse too.
  const refused = await api('invoice-setting', { method: 'PUT', body: JSON.stringify({ data: { numberPattern: 'X-{JJJJ}' } }) });
  assert.equal(refused.status, 400);

  await page.goto(`${APP}/#/neu`);
  await page.fill('[data-testid=recipient-name]', `Maestro Nummernkreis ${stamp}`);
  await page.fill('#r-street', 'Teststraße 1');
  await page.fill('#r-zip', '8510');
  await page.fill('#r-city', 'Stainz');
  await page.fill('[data-testid=item-description]', 'Maestro Test');
  await page.fill('[data-testid=item-price]', '10');
  await page.click('[data-testid=issue]');
  await page.waitForSelector('[data-testid=invoice-title][data-state=issued]', { timeout: 30_000 });
  assert.match(await page.locator('[data-testid=invoice-title]').innerText(), /^Rechnung MAESTRO-\d{4}-\d{3,}$/);

  // The download is named like the stored PDF, after the file name pattern.
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-testid=download-pdf]')]);
  assert.match(download.suggestedFilename(), /^Maestro_\d{4}_\d{3,}\.pdf$/);
});
