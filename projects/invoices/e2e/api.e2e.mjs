// The API page (Swagger UI of the invoices Strapi's openapi.json) and the direct import it documents
// (POST /api/invoices/import/direct, here with the page's login instead of an API token): a dry run, the import, and
// the same file again (409). The invoice belongs to the customer "Maestro API <stamp>".
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { APP, CMS, cleanupHint, openApp, stamp } from './app.mjs';
import { invoicePdf } from './fixtures.mjs';

const customer = `Maestro API ${stamp}`;
const number = `999900${stamp}99`;

let browser;
let page;

before(async () => {
  ({ browser, page } = await openApp());
});

after(async () => {
  await browser?.close();
  cleanupHint();
});

/** POST /api/invoices/import/direct with the page's login: `{ status, body }`. */
async function importDirect(file, fields = {}) {
  const jwt = await page.evaluate(
    () => JSON.parse(localStorage.getItem('hvtdp-invoices-session')).jwt
  );
  const response = await page.request.post(`${CMS}/api/invoices/import/direct`, {
    headers: { Authorization: `Bearer ${jwt}` },
    multipart: {
      file: { name: 'direkt.pdf', mimeType: 'application/pdf', buffer: file },
      ...fields,
    },
  });
  return { status: response.status(), body: await response.json() };
}

test('the API page shows the direct import', async () => {
  await page.goto(`${APP}/#/api`);
  await page.waitForSelector('[data-testid=api-docs][data-state=ready]', { timeout: 30_000 });
  const operation = page.locator('#operations-Import-importDirect');
  await operation.waitFor();
  await operation.locator('.opblock-summary').click();
  await operation.locator('.opblock-body').waitFor();
  await page.click('[data-testid=api-use-login]');
  await page.waitForSelector('[data-testid=api-use-login][data-authorized=true]');
  // Try it out with the login: the import service status answers 200.
  const status = page.locator('#operations-Import-get_invoices_import_service');
  await status.locator('.opblock-summary').click();
  await status.locator('.try-out__btn').click();
  await status.locator('.execute').click();
  const code = status.locator('.live-responses-table tbody .response-col_status').first();
  await code.waitFor();
  assert.equal((await code.innerText()).trim(), '200');
});

test('direct import: dry run, import, duplicate', async () => {
  const file = await invoicePdf(browser, {
    number,
    recipient: customer,
    items: [{ description: 'Bandenwerbung', quantity: 2, cents: 15000 }],
  });

  const dry = await importDirect(file, {
    dryRun: 'true',
    data: JSON.stringify({ state: 'issued', subject: 'API-Test' }),
  });
  assert.equal(dry.status, 200, JSON.stringify(dry.body));
  assert.equal(dry.body.data.dryRun, true);
  assert.equal(dry.body.data.invoice.number, number);
  assert.equal(dry.body.data.invoice.subject, 'API-Test');
  assert.deepEqual(dry.body.data.errors, []);

  const imported = await importDirect(file, { data: JSON.stringify({ state: 'issued' }) });
  assert.equal(imported.status, 200, JSON.stringify(imported.body));
  assert.equal(imported.body.data.number, number);
  assert.equal(imported.body.data.state, 'issued');
  assert.equal(imported.body.data.source, 'import');
  assert.equal(imported.body.data.customer.name, customer);

  const again = await importDirect(file);
  assert.equal(again.status, 409);
  assert.match(again.body.error.message, new RegExp(number));

  // Another file with the same printed number: refused, not renumbered; the dry run says why and keeps nothing.
  const twin = await invoicePdf(browser, {
    number,
    recipient: customer,
    items: [{ description: 'Dressensponsoring', quantity: 1, cents: 5000 }],
  });
  const twinDry = await importDirect(twin, { dryRun: 'true' });
  assert.equal(twinDry.body.data.invoice.number, number);
  assert.ok(twinDry.body.data.errors.some((error) => error.includes('gibt es schon')));
  assert.equal((await importDirect(twin)).status, 409);

  const broken = await importDirect(file, { data: '{nope' });
  assert.equal(broken.status, 400);
});
