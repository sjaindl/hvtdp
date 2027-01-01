// Templates: a new HTML template from the designer (placeholder, page setup, columns and rows of the item table, save),
// its preview PDF, activating it
// (the previous one is put back afterwards), an invoice preview rendered with it, and a Word template uploaded and
// opened in the designer (Maestro can't upload files). The templates are named "Maestro …" (cleanup.mjs removes them).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { APP, CMS, cleanupHint, cmsApi, openApp, stamp } from './app.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const wordTemplate = resolve(
  process.env.INVOICES_STRAPI_DIR ?? resolve(root, '../hvtdp-strapi-invoices'),
  'templates/rechnung.docx'
);
const name = `Maestro Vorlage ${stamp}`;

let browser;
let page;
/** The template that was active before the test activated its own. */
let previous = null;
let created = null;

before(async () => {
  ({ browser, page } = await openApp());
  const { body } = await cmsApi(page, 'invoice-templates?filters[active][$eq]=true');
  previous = body.data[0]?.documentId ?? null;
});

after(async () => {
  if (previous) {
    await cmsApi(page, `invoice-templates/${previous}`, {
      method: 'PUT',
      body: JSON.stringify({ data: { active: true } }),
    });
  }
  await browser?.close();
  cleanupHint();
});

/** A POST to the invoices Strapi that answers a file: `{ status, type, size }`. */
async function fetchFile(path, method = 'GET', data) {
  const jwt = await page.evaluate(
    () => JSON.parse(localStorage.getItem('hvtdp-invoices-session')).jwt
  );
  const response = await page.request.fetch(`${CMS}/api/${path}`, {
    method,
    headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
    data,
  });
  return {
    status: response.status(),
    type: response.headers()['content-type'],
    size: (await response.body()).length,
  };
}

test('a new template from the designer', async () => {
  await page.goto(`${APP}/#/vorlagen/neu`);
  const body = page.locator('[data-testid=template-body]');
  await body.waitFor();
  // The starter layout has the item table and the address block.
  assert.equal(await body.locator('[data-block=positionen]').count(), 1);
  assert.ok((await body.locator('[data-placeholder]').count()) >= 5);

  await page.fill('[data-testid=template-name]', name);
  await body.locator('h3').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' – Test ');
  await page.click('[data-testid="insert-leistungsdatum"]');
  assert.equal(await body.locator('h3 [data-placeholder=leistungsdatum]').count(), 1);
  await page.click('[data-testid=tb-bold]');
  await page.keyboard.type('fett');
  assert.equal(await body.locator('h3 strong').innerText(), 'fett');
  // The selected item table shows its parts as switches: without Menge and the sum.
  const items = body.locator('[data-block=positionen]');
  await items.click();
  await page.click('[data-testid=items-part-menge]');
  await page.click('[data-testid=items-part-summe]');
  assert.equal(await page.getAttribute('[data-testid=items-part-menge]', 'aria-pressed'), 'false');
  assert.equal(await page.getAttribute('[data-testid=items-part-betrag]', 'aria-pressed'), 'true');
  assert.deepEqual(await items.locator('th').allInnerTexts(), [
    'Pos.',
    'Beschreibung',
    'Einzelpreis',
    'Betrag',
  ]);
  assert.equal(await items.locator('tr.summe').count(), 0);
  await page.fill('[data-testid=page-left]', '30');
  await page.waitForFunction(() =>
    document.querySelector('[data-testid=template-sheet]').style.padding.endsWith('30mm')
  );

  await page.click('[data-testid=template-save]');
  await page.waitForURL(/#\/vorlagen\/(?!neu)[a-z0-9]+$/);
  created = page.url().split('/').pop();
  const { body: saved } = await cmsApi(page, `invoice-templates/${created}`);
  assert.equal(saved.data.kind, 'html');
  assert.equal(saved.data.page.left, 30);
  assert.match(saved.data.html, /data-placeholder="leistungsdatum"/);
  assert.match(saved.data.html, /<strong>fett<\/strong>/);
  assert.match(saved.data.html, /<div data-hide="menge,summe" data-block="positionen"/);
});

test('preview and activation', async () => {
  assert.ok(created, 'template created');
  const { body } = await cmsApi(page, `invoice-templates/${created}`);
  const preview = await fetchFile('invoice-templates/preview', 'POST', {
    html: body.data.html,
    footerHtml: body.data.footerHtml,
    page: body.data.page,
  });
  assert.equal(preview.status, 200);
  assert.equal(preview.type, 'application/pdf');
  assert.ok(preview.size > 5000);

  // Unsaved changes are saved first: Strapi prints with the stored template.
  const heading = page.locator('[data-testid=template-body] h3');
  await heading.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' ungespeichert');
  await page.click('[data-testid=template-activate]');
  await page.waitForSelector('[data-testid=template-active]');
  const { body: activated } = await cmsApi(page, `invoice-templates/${created}`);
  assert.match(activated.data.html, /ungespeichert/);
  const active = await cmsApi(page, 'invoice-templates?filters[active][$eq]=true');
  assert.deepEqual(
    active.body.data.map((template) => template.documentId),
    [created]
  );

  // An invoice's preview is rendered with the active (HTML) template.
  const invoices = await cmsApi(page, 'invoices?pagination[pageSize]=1&sort=date:desc');
  if (invoices.body.data.length) {
    const invoice = await fetchFile(`invoices/${invoices.body.data[0].documentId}/preview`);
    assert.equal(invoice.status, 200);
    assert.equal(invoice.type, 'application/pdf');
  }

  // Leaving with unsaved changes asks first (app.mjs accepts).
  await heading.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' verworfen');
  const [dialog] = await Promise.all([
    page.waitForEvent('dialog'),
    page.click('a[aria-label="Zurück zu den Vorlagen"]'),
  ]);
  assert.match(dialog.message(), /Ungespeicherte Änderungen/);
  await page.waitForURL(/#\/vorlagen$/);

  // The active one can't be deleted.
  const refused = await cmsApi(page, `invoice-templates/${created}`, { method: 'DELETE' });
  assert.equal(refused.status, 400);
});

test('a Word template opens in the designer', async () => {
  await page.goto(`${APP}/#/vorlagen`);
  await page.waitForSelector('[data-testid=template-list]');
  await page.setInputFiles('[data-testid=template-upload]', {
    name: `Maestro Word ${stamp}.docx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: readFileSync(wordTemplate),
  });
  const row = page.locator(`[data-testid=template-row][data-name="Maestro Word ${stamp}"]`);
  await row.waitFor();
  assert.equal(await row.getAttribute('data-kind'), 'docx');
  assert.equal(await row.getAttribute('data-active'), 'false');

  await row.locator('[data-testid=template-convert]').click();
  const body = page.locator('[data-testid=template-body]');
  await body.locator('[data-block=positionen]').waitFor({ timeout: 20_000 });
  assert.match(await page.inputValue('[data-testid=template-name]'), /\(bearbeitet\)$/);
  assert.equal(await body.locator('[data-placeholder=nummer]').count(), 1);
});
