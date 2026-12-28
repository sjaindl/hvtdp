// The info mail: the settings card (addresses checked, saved, test mail) and the mail on issuing and resending. The
// local Strapi has no SMTP, so the mails are only logged and the app says so; with SMTP_HOST set they are sent to
// INV_MAIL_TO (default: a reserved example address). The settings are put back afterwards.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { APP, MAIL_FIELDS, cleanupHint, cmsApi, openApp, stamp } from './app.mjs';

const to = process.env.INV_MAIL_TO ?? 'kassa@rechnungen.example';

let browser;
let page;
let original;
let configured;

before(async () => {
  ({ browser, page } = await openApp());
  const { body } = await cmsApi(page, 'invoice-setting');
  original = Object.fromEntries(MAIL_FIELDS.map((key) => [key, body.data[key]]));
  configured = body.data.mailConfigured;
});

after(async () => {
  if (original) {
    const restored = await cmsApi(page, 'invoice-setting', {
      method: 'PUT',
      body: JSON.stringify({ data: original }),
    });
    assert.equal(restored.status, 200, 'settings restored');
  }
  await browser?.close();
  cleanupHint();
});

test('settings: addresses are checked, saved, and get a test mail', async () => {
  await page.goto(`${APP}/#/einstellungen`);
  await page.waitForSelector('[data-testid=save-settings]:enabled');
  const card = page.locator('[data-testid=settings-mail]');
  assert.equal(
    await card.locator('[data-testid=settings-mail-unconfigured]').count(),
    configured ? 0 : 1
  );

  await page.check('[data-testid=settings-mail-enabled]');
  await page.fill('[data-testid=settings-mail-to]', '');
  await card.locator('[data-testid=settings-mail-problem]').waitFor();
  await page.fill('[data-testid=settings-mail-to]', `${to}, kassa`);
  assert.match(await card.locator('[data-testid=settings-mail-problem]').innerText(), /„kassa“/);
  await page.fill('[data-testid=settings-mail-to]', ` ${to} `);
  await page.fill('[data-testid=settings-mail-subject]', 'Neu: {nummer} an {empfaenger.name}');
  assert.equal(await card.locator('[data-testid=settings-mail-problem]').count(), 0);

  await page.click('[data-testid=settings-mail-test]');
  const result = card.locator('[data-testid=settings-mail-result]');
  await result.waitFor();
  assert.equal(await result.getAttribute('data-sent'), String(configured));
  if (!configured) assert.match(await result.innerText(), /nur protokolliert/);

  await page.click('[data-testid=save-settings]');
  await page.waitForSelector('[data-testid=save-settings]:enabled');
  const { body } = await cmsApi(page, 'invoice-setting');
  assert.equal(body.data.infoMailEnabled, true);
  assert.equal(body.data.infoMailTo, to);
  assert.equal(body.data.infoMailSubject, 'Neu: {nummer} an {empfaenger.name}');
});

test('issuing sends the info mail, it can be sent again', async () => {
  await page.goto(`${APP}/#/neu`);
  await page.fill('[data-testid=recipient-name]', `Maestro Info-Mail ${stamp}`);
  await page.fill('[data-testid=item-description]', 'Maestro Test');
  await page.fill('[data-testid=item-price]', '40');
  await page.click('[data-testid=issue]');
  await page.waitForSelector('[data-testid=invoice-title][data-state=issued]', { timeout: 30_000 });
  const note = configured ? /Info-Mail gesendet/ : /Info-Mail nicht gesendet: Kein Mailserver/;
  await page.getByText(note).first().waitFor();

  await page.click('[data-testid=send-info-mail]');
  // The resend's own toast (the issue's one names the invoice).
  await page
    .getByText(configured ? /Info-Mail gesendet/ : /Info-Mail nicht gesendet/)
    .filter({ hasNotText: 'ausgestellt' })
    .first()
    .waitFor();
});
