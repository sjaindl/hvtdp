// The info mail: the settings card (addresses checked, saved, test mail) and the mail on issuing and resending. The
// local Strapi has no SMTP, so the mails are only logged and the app says so; with SMTP_HOST set they go to
// INV_MAIL_TO (default: a reserved example address, which a mail server may refuse — then only the answer is checked,
// not that it was sent). The settings are put back afterwards. Strapi allows 5 mails by hand (test, resend) per user
// in 10 minutes: this file sends 2.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { APP, MAIL_FIELDS, cleanupHint, cmsApi, openApp, stamp } from './app.mjs';

const to = process.env.INV_MAIL_TO ?? 'kassa@rechnungen.example';

let browser;
let page;
let original;
let configured;
/** Whether the mails are expected to go out: SMTP and a real address. */
let sends;

/**
 * The mail's answer: sent, or only logged (no SMTP). Not checked with SMTP and the example address (the server may
 * refuse it) or while the server is slow (`pending`: still trying).
 */
const expectMail = ({ sent, pending }) => {
  if ((configured && !sends) || pending) return;
  assert.equal(sent, sends);
};

before(async () => {
  ({ browser, page } = await openApp());
  const { body } = await cmsApi(page, 'invoice-setting');
  original = Object.fromEntries(MAIL_FIELDS.map((key) => [key, body.data[key]]));
  configured = body.data.mailConfigured;
  sends = configured && !!process.env.INV_MAIL_TO;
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
  await card.locator('[data-testid=settings-mail-problem]', { hasText: '„kassa“' }).waitFor();
  await page.fill('[data-testid=settings-mail-to]', ` ${to} `);
  // The placeholder chips insert at the cursor of the field last focused.
  await page.fill('[data-testid=settings-mail-text]', 'Betrag: ');
  await page.click('[data-testid="mail-insert-summe"]');
  assert.equal(await page.inputValue('[data-testid=settings-mail-text]'), 'Betrag: {summe}');
  await page.fill('[data-testid=settings-mail-subject]', 'Neu: {nummer} an ');
  await page.click('[data-testid="mail-insert-empfaenger.name"]');
  await card.locator('[data-testid=settings-mail-problem]').waitFor({ state: 'detached' });

  await page.click('[data-testid=settings-mail-test]');
  const result = card.locator('[data-testid=settings-mail-result]');
  await result.waitFor();
  expectMail({
    sent: (await result.getAttribute('data-sent')) === 'true',
    pending: (await result.getAttribute('data-pending')) === 'true',
  });
  if (!configured) assert.match(await result.innerText(), /nur protokolliert/);

  await page.click('[data-testid=save-settings]');
  await page.waitForSelector('[data-testid=save-settings]:enabled');
  const { body } = await cmsApi(page, 'invoice-setting');
  assert.equal(body.data.infoMailEnabled, true);
  assert.equal(body.data.infoMailTo, to);
  assert.equal(body.data.infoMailSubject, 'Neu: {nummer} an {empfaenger.name}');
  assert.equal(body.data.infoMailText, 'Betrag: {summe}');
});

test('issuing sends the info mail, it can be sent again', async () => {
  // On its own, without the test above.
  const enabled = await cmsApi(page, 'invoice-setting', {
    method: 'PUT',
    body: JSON.stringify({ data: { infoMailEnabled: true, infoMailTo: to } }),
  });
  assert.equal(enabled.status, 200);

  await page.goto(`${APP}/#/neu`);
  await page.fill('[data-testid=recipient-name]', `Maestro Info-Mail ${stamp}`);
  await page.fill('[data-testid=item-description]', 'Maestro Test');
  await page.fill('[data-testid=item-price]', '40');
  const [issued] = await Promise.all([
    page.waitForResponse((response) => /\/invoices\/[^/]+\/issue$/.test(response.url())),
    page.click('[data-testid=issue]'),
  ]);
  await page.waitForSelector('[data-testid=invoice-title][data-state=issued]', { timeout: 30_000 });
  // The issue's toast is a success of its own; the mail's answer comes apart from it.
  await page.getByText(/Rechnung \d+ ausgestellt/).first().waitFor();
  const { meta } = await issued.json();
  expectMail(meta.mail);
  const toast = meta.mail.sent
    ? 'Info-Mail gesendet'
    : meta.mail.pending
      ? 'Info-Mail wird im Hintergrund gesendet'
      : 'Info-Mail nicht gesendet';
  await page.getByText(toast).first().waitFor();
  if (!configured) assert.match(meta.mail.error, /Kein Mailserver/);

  // Sending again asks first (app.mjs accepts).
  const [dialog, resent] = await Promise.all([
    page.waitForEvent('dialog'),
    page.waitForResponse((response) => response.url().endsWith('/info-mail')),
    page.click('[data-testid=send-info-mail]'),
  ]);
  assert.match(dialog.message(), new RegExp(`Info-Mail zu Rechnung \\d+ an ${to}`));
  assert.equal(resent.status(), 200);
  expectMail((await resent.json()).data);
});
