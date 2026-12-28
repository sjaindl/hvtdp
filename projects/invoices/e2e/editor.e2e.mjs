// What Maestro can't do on web: pick an option of a native <select> (payment term) and answer confirm() dialogs
// (Ausstellen, deleting a draft or a customer).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { APP, cleanupHint, openApp, stamp } from './app.mjs';

let browser;
let page;

before(async () => {
  ({ browser, page } = await openApp());
});

after(async () => {
  await browser?.close();
  cleanupHint();
});

test('a payment term with Skonto: preview, saved with the draft', async () => {
  await page.goto(`${APP}/#/neu`);
  await page.fill('[data-testid=recipient-name]', `Maestro Skonto ${stamp}`);
  await page.fill('[data-testid=item-description]', 'Maestro Test');
  await page.fill('[data-testid=item-price]', '100');

  const select = page.locator('[data-testid=payment-term]');
  const skonto = await select.locator('option', { hasText: /Skonto/ }).first().getAttribute('value');
  assert.ok(skonto, 'a payment term with Skonto (scripts/setup.js creates one)');
  await select.selectOption(skonto);
  const preview = page.locator('[data-testid=payment-preview]');
  assert.ok(await preview.getAttribute('data-due'));
  assert.ok(Number(await preview.getAttribute('data-discount')) > 0);

  await page.click('[data-testid=save]');
  await page.waitForURL(/#\/[a-z0-9]{20,}$/);
  await page.reload();
  await page.waitForSelector('[data-testid=payment-preview][data-discount]');
  assert.ok(Number(await page.locator('[data-testid=payment-preview]').getAttribute('data-discount')) > 0);

  await page.click('[data-testid=delete-invoice]');
  await page.waitForSelector('[data-testid=invoice-list]');
});

test('Ausstellen: number, read-only, due date, listed at the customer', async () => {
  const customer = `Maestro Ausstellen ${stamp}`;
  await page.goto(`${APP}/#/neu`);
  await page.fill('[data-testid=recipient-name]', customer);
  await page.fill('#r-street', 'Teststraße 1');
  await page.fill('#r-zip', '8510');
  await page.fill('#r-city', 'Stainz');
  await page.fill('[data-testid=item-description]', 'Maestro Test');
  await page.fill('[data-testid=item-price]', '80');

  await page.click('[data-testid=issue]');
  await page.waitForSelector('[data-testid=invoice-title][data-state=issued]', { timeout: 30_000 });
  assert.match(await page.locator('[data-testid=invoice-title]').innerText(), /^Rechnung \d{10}$/);
  assert.ok(await page.locator('[data-testid=recipient-name]').isDisabled());
  assert.ok(await page.locator('[data-testid=payment-preview]').getAttribute('data-due'));

  await page.click('[data-testid=customer-link]');
  await page.waitForSelector('[data-testid=customer-invoices] a[data-state=issued]');
  // With an invoice, the customer can't be deleted.
  assert.equal(await page.locator('[data-testid=delete-customer]').count(), 0);
});

test('a customer without invoices can be deleted', async () => {
  const customer = `Maestro Löschen ${stamp}`;
  await page.goto(`${APP}/#/kunden/neu`);
  await page.fill('[data-testid=customer-name]', customer);
  await page.click('[data-testid=save-customer]');
  await page.waitForSelector('[data-testid=delete-customer]');
  await page.click('[data-testid=delete-customer]');
  await page.waitForSelector('[data-testid=customer-list], [data-testid=customer-search]');
  await page.fill('[data-testid=customer-search]', customer);
  assert.equal(await page.locator(`a[data-name="${customer}"]`).count(), 0);
});
