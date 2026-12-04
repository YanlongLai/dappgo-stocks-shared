#!/usr/bin/env node
/**
 * Read-only snapshot of a RevenueCat project's purchase setup (apps, entitlements, offerings).
 * usage: node scripts/revenuecat-snapshot.mjs --project <projXXXX> --key-file <path> --out <file>
 * The key needs project_configuration read permissions (apps, entitlements, offerings, packages, products).
 * The key is read from the file and never printed. Only GET requests are made.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { snapshotFromApi } = require('../src/release/revenuecat-config.cjs');

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, value, i, all) => (value.startsWith('--') ? [...acc, [value.slice(2), all[i + 1]]] : acc), []));
if (!args.project || !args['key-file'] || !args.out) {
  console.error('usage: revenuecat-snapshot.mjs --project <id> --key-file <path> --out <file>');
  process.exit(2);
}
const key = readFileSync(args['key-file'], 'utf8').trim();
const base = `https://api.revenuecat.com/v2/projects/${encodeURIComponent(args.project)}`;

async function list(path) {
  const all = [];
  let url = `${base}/${path}${path.includes('?') ? '&' : '?'}limit=100`;
  while (url) {
    const response = await fetch(url, { method: 'GET', headers: { Authorization: `Bearer ${key}` } });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(`${path.split('?')[0]}: HTTP ${response.status} ${body.message ?? ''}`.trim());
    }
    const page = await response.json();
    all.push(...(page.items ?? []));
    url = page.next_page ? `https://api.revenuecat.com${page.next_page}` : null;
  }
  return { items: all };
}

const snapshot = snapshotFromApi({
  apps: await list('apps'),
  entitlements: await list('entitlements?expand=items.product'),
  offerings: await list('offerings?expand=items.package.product'),
}, { projectId: args.project, fetchedAt: new Date().toISOString().slice(0, 10) });
writeFileSync(args.out, `${JSON.stringify(snapshot, null, 2)}\n`);
console.log(`wrote ${args.out}: ${snapshot.apps.length} apps, ${snapshot.entitlements.length} entitlements, ${snapshot.offerings.length} offerings`);
