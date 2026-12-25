#!/usr/bin/env node
// Deletes the tournaments the Maestro flows created ("Maestro …") from the local Strapi, with their draw, teams
// and stages (Strapi doesn't remove related entries on its own).
//
//   node projects/turnier/maestro/cleanup.mjs [--dry-run] [--allow-remote]
//
// Env: CMS_URL (default http://localhost:1337; another host only with --allow-remote), TP_EMAIL / TP_PASSWORD
// (Turnier-Admin; the local test user only on localhost), TP_PREFIX (name prefix, default "Maestro ").
const CMS_URL = process.env.CMS_URL ?? 'http://localhost:1337';
const CMS = `${CMS_URL}/api`;
const PREFIX = process.env.TP_PREFIX ?? 'Maestro ';
const dryRun = process.argv.includes('--dry-run');
const local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(CMS_URL).hostname);
if (!local && !process.argv.includes('--allow-remote')) {
  console.error(`${CMS_URL} ist kein lokales Strapi – nur mit --allow-remote (und TP_EMAIL/TP_PASSWORD).`);
  process.exit(1);
}
if (!local && !(process.env.TP_EMAIL && process.env.TP_PASSWORD)) {
  console.error('Für ein entferntes Strapi braucht es TP_EMAIL und TP_PASSWORD.');
  process.exit(1);
}

async function call(method, path, body, jwt) {
  const res = await fetch(`${CMS}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(`${method} ${path} → ${res.status}: ${json?.error?.message ?? text}`);
  }
  return json;
}

const { jwt } = await call('POST', '/auth/local', {
  identifier: process.env.TP_EMAIL ?? 'turnier-test@example.com',
  password: process.env.TP_PASSWORD ?? 'Turnier-Test-1',
});

const { data: tournaments } = await call('GET', '/tournaments/overview', null, jwt);
const targets = tournaments.filter((tournament) => tournament.name.startsWith(PREFIX));
if (!targets.length) {
  console.log(`Keine Turniere mit „${PREFIX}“.`);
  process.exit(0);
}

let failed = 0;
for (const { documentId, name } of targets) {
  if (dryRun) {
    console.log(`würde löschen: ${name} (${documentId})`);
    continue;
  }
  try {
    const admin = await call('GET', `/tournaments/${documentId}/admin`, null, jwt);
    if (admin.matches?.length || admin.groups?.length) {
      await call('DELETE', `/tournaments/${documentId}/draw`, null, jwt);
    }
    for (const team of admin.teams ?? []) {
      await call('DELETE', `/tournament-teams/${team.id}`, null, jwt);
    }
    for (const stage of admin.stages ?? []) {
      await call('DELETE', `/tournament-stages/${stage.id}`, null, jwt);
    }
    await call('DELETE', `/tournaments/${documentId}`, null, jwt);
    console.log(`gelöscht: ${name}`);
  } catch (error) {
    failed++;
    console.error(`nicht gelöscht: ${name} – ${error.message}`);
  }
}
console.log(
  dryRun
    ? `${targets.length} Turnier(e) gefunden (--dry-run, nichts gelöscht).`
    : `${targets.length - failed} von ${targets.length} Turnier(en) gelöscht.`
);
process.exit(failed ? 1 : 0);
