// Einstellungen with what Maestro can't do on web: the native <select>s (default payment term, counter reset), issuing
// an invoice with another number scheme and downloading its PDF, and the import service card (checked against an
// address nothing answers on), and the look (style, color, preview). The settings are put back as they were afterwards.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { APP, SERVICE_FIELDS, cleanupHint, cmsApi, openApp, stamp } from './app.mjs';

let browser;
let page;
let original;

const api = (path, init) => cmsApi(page, path, init);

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
    const { numberPattern, numberReset, fileNamePattern, paymentTerm, brand, brandPrimary, brandHeader, brandGlow } = original;
    const service = Object.fromEntries(SERVICE_FIELDS.map((key) => [key, original[key]]));
    const restored = await api('invoice-setting', {
      method: 'PUT',
      body: JSON.stringify({
        data: { numberPattern, numberReset, fileNamePattern, paymentTerm: paymentTerm?.documentId ?? null, ...service, brand, brandPrimary, brandHeader, brandGlow },
      }),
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

test('import service: an address is needed, the check tells why it fails, the key is never sent back', async () => {
  await openSettings();
  const url = page.locator('[data-testid=settings-service-url]');
  await page.locator('[data-testid=settings-service-enabled]').check();
  await url.fill('');
  assert.match(await page.locator('[data-testid=settings-service-problem]').innerText(), /Adresse des Dienstes/);

  // Nothing listens on port 9 (discard).
  await url.fill('http://127.0.0.1:9');
  await page.click('[data-testid=settings-service-check]');
  const status = page.locator('[data-testid=settings-service-status]');
  await status.waitFor();
  assert.equal(await status.getAttribute('data-available'), 'false');
  assert.match(await status.innerText(), /nicht erreichbar/);

  if (original.importServiceKeySet) return; // a stored key can't be put back: leave it alone
  const key = page.locator('[data-testid=settings-service-key]');
  await key.fill(`maestro-${stamp}`);
  await save();
  await openSettings();
  assert.equal(await key.getAttribute('data-key-set'), 'true');
  assert.equal(await key.inputValue(), '');
  const { body } = await api('invoice-setting');
  assert.equal(body.data.importServiceKeySet, true);
  assert.equal('importServiceKey' in body.data, false);

  await page.click('[data-testid=settings-service-key-remove]');
  await save();
  await openSettings();
  assert.equal(await key.getAttribute('data-key-set'), 'false');
});

test('the look: a style and a color show at once, count once saved, the saved look returns on leaving', async () => {
  // The primary button's color (it fades over 300 ms, so the new one is waited for).
  const buttonColor = async (rgb) => {
    // Not hovered (after „Speichern“ the pointer would still be on it).
    await page.mouse.move(0, 0);
    await page.waitForFunction(
      (rgb) => getComputedStyle(document.querySelector('[data-testid=save-settings]')).backgroundColor === rgb,
      rgb
    );
  };
  const look = () =>
    page.evaluate(() => ({
      primary: document.documentElement.hasAttribute('data-brand-primary'),
      color: document.documentElement.style.getPropertyValue('--brand-primary'),
    }));

  await openSettings();
  await page.click('[data-testid=brand-blau]');
  await page.waitForSelector('[data-testid=brand-blau][aria-checked=true]');
  assert.deepEqual(await look(), { primary: true, color: '#2563eb' });
  await buttonColor('rgb(37, 99, 235)');
  // The browser bar follows: the primary color, in dark mode the header's surface.
  const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  assert.equal(await page.getAttribute('meta[name=theme-color]', 'content'), dark ? '#0d111d' : '#2563eb');
  // Not a color: refused, the field shows the color in effect again.
  await page.fill('[data-testid=brand-primary-hex]', 'red');
  await page.press('[data-testid=brand-primary-hex]', 'Tab');
  assert.equal(await page.inputValue('[data-testid=brand-primary-hex]'), '#2563eb');
  // Left without saving: the saved look is back.
  await page.goto(`${APP}/#/kunden`);
  await page.waitForSelector('[data-testid=customer-list], app-empty-state');
  assert.equal(await page.evaluate(() => document.documentElement.hasAttribute('data-brand-primary')), false);

  // Saved: style and an own primary color, in Strapi and in the app.
  await openSettings();
  await page.click('[data-testid=brand-blau]');
  await page.fill('[data-testid=brand-primary-hex]', '#7C3AED');
  await page.press('[data-testid=brand-primary-hex]', 'Tab');
  await save();
  const { body } = await api('invoice-setting');
  assert.equal(body.data.brand, 'blau');
  assert.equal(body.data.brandPrimary, '#7c3aed');
  assert.deepEqual(await look(), { primary: true, color: '#7c3aed' });
  await buttonColor('rgb(124, 58, 237)');
  // Kept for the next visit (the login page).
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('hvtdp-invoices-brand')).brandPrimary), '#7c3aed');
  // A device that never logged in: the login page reads it from the public brand route.
  const fresh = await browser.newPage();
  await fresh.goto(`${APP}/#/login`);
  await fresh.waitForFunction(() => document.documentElement.style.getPropertyValue('--brand-primary') === '#7c3aed');
  await fresh.close();

  // Back to Pink: its own colors, the override is dropped.
  await page.click('[data-testid=brand-pink]');
  await page.locator('[data-testid=brand-primary-reset]').waitFor({ state: 'detached' });
  await save();
  const { body: reset } = await api('invoice-setting');
  assert.equal(reset.data.brand, 'pink');
  assert.equal(reset.data.brandPrimary, null);
  assert.equal((await look()).primary, false);
});
