// Auswertung: the tiles match the invoices Strapi has (issued and paid ones of the year), a month column and a
// customer row filter the page through the query string, the CSV holds the filtered invoices. Reads only.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { APP, cleanupHint, cmsApi, openApp } from './app.mjs';

let browser;
let page;
let invoices;

const yearOf = (invoice) => invoice.fiscalYear ?? Number(invoice.date.slice(0, 4));
const cents = (total) => Math.round(Number(total) * 100);

before(async () => {
  ({ browser, page } = await openApp());
  invoices = [];
  for (let p = 1; ; p++) {
    const { body } = await cmsApi(
      page,
      `invoices?pagination[page]=${p}&pagination[pageSize]=100&populate[customer][fields][0]=name`
    );
    invoices.push(...body.data);
    if (p >= body.meta.pagination.pageCount) break;
  }
});

after(async () => {
  await browser?.close();
  cleanupHint();
});

const value = async (testid) =>
  Number(await page.getAttribute(`[data-testid=${testid}]`, 'data-value'));

test('the tiles match Strapi for the newest year and all years', async () => {
  assert.ok(invoices.length, 'local invoices');
  const year = Math.max(...invoices.map(yearOf));
  const counted = (list) => list.filter((invoice) => ['issued', 'paid'].includes(invoice.state));

  await page.goto(`${APP}/#/auswertung`);
  await page.waitForSelector('[data-testid=report-kpis]');
  assert.equal(await page.innerText('[data-testid=report-title]'), String(year));
  const ofYear = counted(invoices.filter((invoice) => yearOf(invoice) === year));
  assert.equal(await value('kpi-count'), ofYear.length);
  assert.equal(
    await value('kpi-billed'),
    ofYear.reduce((sum, invoice) => sum + cents(invoice.total), 0)
  );
  assert.equal(
    await value('kpi-open'),
    ofYear
      .filter((invoice) => invoice.state === 'issued')
      .reduce((sum, invoice) => sum + cents(invoice.total), 0)
  );
  assert.equal(await page.getAttribute('[data-testid=report-periods]', 'data-count'), '12');

  await page.click('[data-testid=report-year-alle]');
  await page.waitForSelector('[data-testid=report-title]:text-is("Alle Jahre")');
  assert.equal(await value('kpi-count'), counted(invoices).length);
  assert.equal(
    await page.getAttribute('[data-testid=report-invoices]', 'data-count'),
    String(invoices.length)
  );
});

test('a month column and a customer row filter the page', async () => {
  // The newest year with counted invoices (a year with only drafts has no column to click).
  const year = Math.max(
    ...invoices.filter((invoice) => ['issued', 'paid'].includes(invoice.state)).map(yearOf)
  );
  await page.goto(`${APP}/#/auswertung?jahr=${year}`);
  await page.waitForSelector(`[data-testid=report-title]:text-is("${year}")`);
  await page.waitForSelector("[data-testid=report-periods][data-count='12']");
  const column = page.locator('[data-testid^=period-][data-billed]:not([data-billed="0"])').first();
  await column.waitFor();
  const month = (await column.getAttribute('data-testid')).replace('period-', '');
  await column.click();
  await page.waitForFunction((m) => location.hash.includes(`monat=${m}`), month);
  await page.waitForSelector(`[data-testid=period-${month}][aria-pressed=true]`);
  const shown = Number(await page.getAttribute('[data-testid=report-invoices]', 'data-count'));
  const ofMonth = invoices.filter((invoice) => {
    const booked =
      invoice.fiscalYear != null && invoice.fiscalYear < Number(invoice.date.slice(0, 4));
    return (
      yearOf(invoice) === year && (booked ? 12 : Number(invoice.date.slice(5, 7))) === Number(month)
    );
  });
  assert.equal(shown, ofMonth.length);

  // Narrowed to a customer of that month, if one has a customer (imports may not).
  const row = page.locator('[data-testid=customer-row]').first();
  if (await row.count()) {
    const name = await row.getAttribute('data-name');
    await row.click();
    await page.waitForSelector(`[data-testid=customer-table] tr.is-active [data-name="${name}"]`);
    const expected = ofMonth.filter((invoice) => invoice.customer?.name === name).length;
    await page.waitForSelector(`[data-testid=report-invoices][data-count="${expected}"]`);
  }

  const download = page.waitForEvent('download');
  await page.click('[data-testid=report-csv]');
  const file = await download;
  assert.match(
    file.suggestedFilename(),
    new RegExp(`^Rechnungen_${year}_${month.padStart(2, '0')}\\.csv$`)
  );

  await page.click('[data-testid=report-reset]');
  await page.waitForSelector('[data-testid^=period-][aria-pressed=true]', { state: 'detached' });
  assert.equal(await page.locator('[data-testid=report-reset]').count(), 0);
});
