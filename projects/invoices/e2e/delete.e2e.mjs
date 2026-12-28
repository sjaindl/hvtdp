// Deleting invoices (Maestro can't answer confirm()/prompt() on web): a draft, an imported invoice (simple
// confirmation) and an invoice issued here (its number has to be typed in; a wrong one keeps it). The invoices
// belong to the customer "Maestro Löschen <stamp>".
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { APP, CMS, cleanupHint, cmsApi, openApp, stamp } from './app.mjs';
import { invoicePdf } from './fixtures.mjs';

const customer = `Maestro Löschen ${stamp}`;

let browser;
let page;

before(async () => {
  ({ browser, page } = await openApp());
});

after(async () => {
  await browser?.close();
  cleanupHint();
});

/** A draft for the test customer, created through the API: its documentId. */
async function draft(description = 'Maestro Test') {
  const { status, body } = await cmsApi(page, 'invoices', {
    method: 'POST',
    body: JSON.stringify({
      data: {
        date: new Date().toISOString().slice(0, 10),
        recipient: { name: customer },
        items: [{ description, quantity: 1, unitPrice: 25 }],
      },
    }),
  });
  assert.equal(status, 201, JSON.stringify(body));
  return body.data.documentId;
}

/** Opens the invoice and clicks „Löschen“, answering the dialog with `answer` (prompt) or accepting it. */
async function deleteInEditor(documentId, answer) {
  await page.goto(`${APP}/#/${documentId}`);
  await page.waitForSelector('[data-testid=delete-invoice]:enabled');
  page.removeAllListeners('dialog');
  page.once('dialog', (dialog) => (answer === undefined ? dialog.accept() : dialog.accept(answer)));
  await page.click('[data-testid=delete-invoice]');
}

const exists = async (documentId) => (await cmsApi(page, `invoices/${documentId}`)).status === 200;
const restoreDialogs = () => {
  page.removeAllListeners('dialog');
  page.on('dialog', (dialog) => dialog.accept());
};

test('a draft is deleted after a confirmation', async () => {
  const documentId = await draft();
  await deleteInEditor(documentId);
  await page.waitForURL(/#\/$/);
  assert.equal(await exists(documentId), false);
  restoreDialogs();
});

test('an issued invoice only with its number', async () => {
  const documentId = await draft('Maestro Ausgestellt');
  const issued = await cmsApi(page, `invoices/${documentId}/issue`, { method: 'POST' });
  assert.equal(issued.status, 200);
  const { number } = issued.body.data;

  // The core DELETE is refused for issued invoices.
  assert.equal((await cmsApi(page, `invoices/${documentId}`, { method: 'DELETE' })).status, 400);

  await deleteInEditor(documentId, '0000');
  await page.getByText('Die Nummer stimmt nicht').first().waitFor();
  assert.equal(await exists(documentId), true);

  // Strapi checks the number too.
  assert.equal(
    (await cmsApi(page, `invoices/${documentId}/remove?confirm=0000`, { method: 'DELETE' })).status,
    409
  );

  await deleteInEditor(documentId, ` ${number} `);
  await page.waitForURL(/#\/$/);
  assert.equal(await exists(documentId), false);

  // The number isn't given again, even though it was the newest.
  const next = await cmsApi(page, `invoices/${await draft('Maestro Danach')}/issue`, {
    method: 'POST',
  });
  assert.equal(next.status, 200);
  assert.notEqual(next.body.data.number, number);
  // Gone from the list.
  await page.waitForSelector('[data-testid=invoice-list], app-empty-state');
  assert.equal(await page.locator(`[data-number="${number}"]`).count(), 0);
  restoreDialogs();
});

test('an imported invoice after a confirmation', async () => {
  const jwt = await page.evaluate(
    () => JSON.parse(localStorage.getItem('hvtdp-invoices-session')).jwt
  );
  const file = await invoicePdf(browser, {
    number: `999900${stamp}77`,
    recipient: customer,
    items: [{ description: 'Import', quantity: 1, cents: 5000 }],
  });
  const response = await page.request.post(`${CMS}/api/invoices/import/direct`, {
    headers: { Authorization: `Bearer ${jwt}` },
    multipart: { file: { name: 'import.pdf', mimeType: 'application/pdf', buffer: file } },
  });
  assert.equal(response.status(), 200);
  const { documentId } = (await response.json()).data;

  await deleteInEditor(documentId);
  await page.waitForURL(/#\/$/);
  assert.equal(await exists(documentId), false);
  restoreDialogs();
});
