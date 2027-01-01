#!/usr/bin/env node
// Deletes what the Rechnungen UI tests created (customers, invoices and payment terms named "Maestro …") from the
// local invoices Strapi, plus the numbers deleted test invoices retired. Deleting issued invoices through the API would
// retire their numbers (and needs each number), so this runs the Strapi repo's scripts/cleanup-test-data.js, which only
// works against its local SQLite database.
//
//   node projects/invoices/maestro/cleanup.mjs [--dry-run] [--prefix "Maestro "]
//
// Env: INVOICES_STRAPI_DIR (default: the sibling repo ../hvtdp-strapi-invoices).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const strapiDir = resolve(process.env.INVOICES_STRAPI_DIR ?? resolve(root, '../hvtdp-strapi-invoices'));
const script = resolve(strapiDir, 'scripts/cleanup-test-data.js');
if (!existsSync(script)) {
  console.error(`${script} fehlt – INVOICES_STRAPI_DIR auf das Repo hvtdp-strapi-invoices setzen.`);
  process.exit(1);
}

const { status } = spawnSync(process.execPath, [script, ...process.argv.slice(2)], {
  cwd: strapiDir,
  stdio: 'inherit',
});
process.exit(status ?? 1);
