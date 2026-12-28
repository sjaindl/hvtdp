// Shared setup of the Rechnungen UI tests: a logged-in Chromium page on the local app (npm run start:invoices, invoices
// Strapi on :1338). Test data is named "Maestro …"; `node projects/invoices/maestro/cleanup.mjs` removes it, or the run
// does when INV_CLEANUP=1.
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const APP = process.env.INV_APP_URL ?? 'http://localhost:4202';
export const CMS = process.env.INV_CMS_URL ?? 'http://localhost:1338';
/** Makes this run's names and numbers unique. */
export const stamp = String(Date.now()).slice(-6);

/** Chromium with a logged-in page; confirm dialogs are accepted. */
export async function openApp() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto(`${APP}/#/login`);
  await page.fill('#login-email', process.env.INV_USER ?? 'rechnungen');
  await page.fill('#login-password', process.env.INV_PASSWORD ?? 'Rechnungen-Test-2026');
  await page.click('[data-testid=login-submit]');
  await page.waitForSelector('nav[aria-label=Bereiche]');
  return { browser, page };
}

/** A request to the invoices Strapi with the page's login: `{ status, body }`. */
export const cmsApi = (page, path, init = {}) =>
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

/** The settings' import service fields, to put back after a test changed them. */
export const SERVICE_FIELDS = ['importServiceEnabled', 'importServiceUrl', 'importServiceProvider'];
/** The settings' info mail fields, likewise. */
export const MAIL_FIELDS = ['infoMailEnabled', 'infoMailTo', 'infoMailSubject', 'infoMailText'];

/** Removes the test data (INV_CLEANUP=1), otherwise says how. */
export function cleanupHint() {
  if (process.env.INV_CLEANUP !== '1') {
    console.log('Testdaten entfernen: node projects/invoices/maestro/cleanup.mjs');
    return;
  }
  const script = resolve(dirname(fileURLToPath(import.meta.url)), '../maestro/cleanup.mjs');
  spawnSync(process.execPath, [script], { stdio: 'inherit' });
}
