// Deleting invoices (Maestro can't answer confirm()/prompt() on web): a draft (simple confirmation), an invoice issued
// here and an imported one (their number has to be typed in; a wrong one keeps them). The invoices belong to the
// customer "Maestro Löschen <stamp>"; the numbers they retire go with the test data cleanup.
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';

import { APP, CMS, cleanupHint, cmsApi, openApp, stamp } from './app.mjs';
import { invoicePdf } from './fixtures.mjs';

const customer = `Maestro Löschen ${stamp}`;

let browser;
let page;

before(async () => {
  ({ browser, page } = await openApp());
});

// Back to accepting every dialog, also after a failed test (a missing handler would hang the next one).
afterEach(() => {
  page.removeAllListeners('dialog');
  page.on('dialog', (dialog) => dialog.accept());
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

/** Opens the invoice from the list (where a delete returns to). */
const openInvoice = async (documentId) => {
  await page.goto(`${APP}/#/`);
  await page.goto(`${APP}/#/${documentId}`);
  await page.waitForSelector('[data-testid=delete-invoice]:enabled');
};

/** Clicks „Löschen“ in the open invoice, answering the dialog with `answer` (prompt) or accepting it. */
async function clickDelete(answer) {
  page.removeAllListeners('dialog');
  page.once('dialog', (dialog) => (answer === undefined ? dialog.accept() : dialog.accept(answer)));
  await page.click('[data-testid=delete-invoice]');
}

const exists = async (documentId) => (await cmsApi(page, `invoices/${documentId}`)).status === 200;

/** The test customer's documentId (Strapi creates it with the first draft). */
async function customerId() {
  const { body } = await cmsApi(
    page,
    `customers?filters[name][$eq]=${encodeURIComponent(customer)}`
  );
  return body.data[0].documentId;
}

test('a draft is deleted after a confirmation, back to the customer it was opened from', async () => {
  const documentId = await draft();
  const customerDoc = await customerId();
  await page.goto(`${APP}/#/`);
  await page.goto(`${APP}/#/kunden/${customerDoc}`);
  await page.click(`[data-testid=customer-invoices] a[href="#/${documentId}"]`);
  await page.waitForSelector('[data-testid=delete-invoice]:enabled');

  await clickDelete();
  await page.waitForURL(new RegExp(`#/kunden/${customerDoc}$`));
  assert.equal(await exists(documentId), false);
  // The customer page replaced the deleted invoice's history entry: Back doesn't open it again.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        addEventListener('popstate', resolve, { once: true });
        history.back();
      })
  );
  assert.match(page.url(), new RegExp(`#/kunden/${customerDoc}$`));
});

test('a new invoice from the customer page returns there after a delete', async () => {
  const customerDoc = await customerId();
  await page.goto(`${APP}/#/kunden/${customerDoc}`);
  await page.click('[data-testid=invoice-for-customer]');
  await page.waitForSelector('[data-testid=item-description]');
  await page.fill('[data-testid=item-description]', 'Maestro Neu');
  await page.fill('[data-testid=item-price]', '10');
  await page.click('[data-testid=save]');
  await page.waitForSelector('[data-testid=delete-invoice]:enabled');
  const documentId = new URL(page.url()).hash.slice(2);

  await clickDelete();
  await page.waitForURL(new RegExp(`#/kunden/${customerDoc}$`));
  assert.equal(await exists(documentId), false);
});

test('an issued invoice only with its number, even when issued after the page was loaded', async () => {
  const documentId = await draft('Maestro Ausgestellt');
  await openInvoice(documentId);
  const issued = await cmsApi(page, `invoices/${documentId}/issue`, { method: 'POST' });
  assert.equal(issued.status, 200);
  const { number } = issued.body.data;

  // The core DELETE is refused for issued invoices.
  assert.equal((await cmsApi(page, `invoices/${documentId}`, { method: 'DELETE' })).status, 400);

  // The page still shows the draft, but asks for the number of the invoice as it is now and then shows it issued.
  await clickDelete('0000');
  await page.waitForSelector('[data-testid=invoice-title][data-state=issued]');
  await page.waitForSelector('[role=alert]');
  assert.equal(await exists(documentId), true);

  // Strapi checks the number too.
  assert.equal(
    (await cmsApi(page, `invoices/${documentId}/remove?confirm=0000`, { method: 'DELETE' })).status,
    409
  );

  await openInvoice(documentId);
  await clickDelete(` ${number} `);
  await page.waitForURL(/#\/$/);
  assert.equal(await exists(documentId), false);

  // The number isn't given again, even though it was the newest.
  const nextId = await draft('Maestro Danach');
  const next = await cmsApi(page, `invoices/${nextId}/issue`, { method: 'POST' });
  assert.equal(next.status, 200);
  assert.notEqual(next.body.data.number, number);
  // Gone from the list.
  await page.waitForSelector('[data-testid=invoice-list], app-empty-state');
  assert.equal(await page.locator(`[data-number="${number}"]`).count(), 0);

  const removed = await cmsApi(
    page,
    `invoices/${nextId}/remove?confirm=${encodeURIComponent(next.body.data.number)}`,
    { method: 'DELETE' }
  );
  assert.equal(removed.status, 200);
});

test('an imported invoice only with its number', async () => {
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
  const { documentId, number } = (await response.json()).data;

  assert.equal(
    (await cmsApi(page, `invoices/${documentId}/remove`, { method: 'DELETE' })).status,
    409
  );

  await openInvoice(documentId);
  await clickDelete(number);
  await page.waitForURL(/#\/$/);
  assert.equal(await exists(documentId), false);
});
