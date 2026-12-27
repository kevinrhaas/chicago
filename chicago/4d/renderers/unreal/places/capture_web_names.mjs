#!/usr/bin/env node
/**
 * capture_web_names.mjs — what the running web page's Go to lists, for check_places.mjs --web.
 *
 *   node capture_web_names.mjs --year 1904 --out web_1904.json [--url http://127.0.0.1:8137/renderers/web/]
 *
 * Opens the page headless, waits for the town, hands Go to its pictures file as the page does
 * when Go to opens, and writes every row's kind, id, label and position.
 */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const argv = process.argv.slice(2);
const value = (n, d = null) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const year = value('--year', '1835'), out = value('--out');
if (!out) { console.error('usage: capture_web_names.mjs --year Y --out FILE [--url BASE]'); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(value('--playwright', 'playwright'));
const url = new URL(value('--url', 'http://127.0.0.1:8137/renderers/web/'));
url.searchParams.set('year', year);
url.searchParams.set('detail', 'light');

const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await page.goto(url.href);
  await page.waitForFunction(() => window.__chicago4d?.destinations || window.__chicago4d?.error, null, { timeout: 600_000 });
  const doc = await page.evaluate(async () => {
    const api = window.__chicago4d;
    if (!api.destinations) throw new Error(String(api.error));
    const base = new URL('../../data/', location.href);
    if (!api.destinations.photosAdded) {
      const res = await fetch(new URL(`pictures/${api.scene?.id ?? new URLSearchParams(location.search).get('year')}.json`, base));
      if (res.ok) api.destinations.addPhotos(await res.json());
    }
    return { photosAdded: api.destinations.photosAdded,
      targets: api.destinations.targets.map(({ kind, id, label, e, n }) => ({ kind, id, label, e, n })) };
  });
  writeFileSync(out, JSON.stringify({ year, url: url.href, ...doc }));
  console.log(`${year}: ${doc.targets.length} rows, pictures ${doc.photosAdded ? 'read' : 'not read'}`);
} finally {
  await browser.close();
}
