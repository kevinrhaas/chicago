#!/usr/bin/env node
/**
 * T-4640: a hosted model, asked for by a real browser from the site's real addresses.
 *
 *     node tools/test_hosted_assets_browser.mjs --site SITE          # the media host stood in from SITE
 *     node tools/test_hosted_assets_browser.mjs --site SITE --live   # the media host itself (the upload workflow)
 *
 * The page is served on each origin the media host allows (tools/hosted-assets.json) by
 * routing that origin to this checkout: the shipped published-assets.js, the catalogue
 * built from the stamp, and a 404 where a deployed tree holds no file for the model. So
 * the browser applies its own CORS rules to the media host's answer, which is the part no
 * Node test can ask. With --live nothing stands in for the host: its bytes, its CORS
 * header and its cache header are the ones a visitor gets. Without it, SITE's file answers
 * (CORS open) and two more cases run: a host that refuses, and a host that answers other
 * bytes, which must each end in a named failure and never in parsed bytes.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readConfig, publicBase } from './hosted_assets.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** A workflow installs Playwright globally, which a bare ESM import does not find. */
async function loadChromium() {
  let ns;
  try { ns = await import('playwright'); } catch {
    const root = (process.env.NODE_PATH || execSync('npm root -g', { encoding: 'utf8' })).trim().split(path.delimiter)[0];
    ns = await import(pathToFileURL(path.join(root, 'playwright', 'index.js')).href);
  }
  return (ns.chromium ? ns : ns.default).chromium;
}
const chromium = await loadChromium();
const args = process.argv.slice(2);
const option = (name) => { const at = args.indexOf(name); return at < 0 ? null : args[at + 1]; };
const live = args.includes('--live');
const site = path.resolve(option('--site') || path.join(HERE, '../../../site/4d'));
const config = readConfig();
const base = publicBase();
const assets = Object.fromEntries(Object.entries(config.assets)
  .map(([rel, a]) => [rel, { media: a.media, sha256: a.sha256, bytes: a.bytes }]));
const catalogue = JSON.stringify({ schema: 1, public_base: base, origins: config.origins, assets });
const moduleSource = readFileSync(path.join(HERE, '../renderers/web/js/published-assets.js'));

const browser = await chromium.launch(process.env.PW_EXECUTABLE ? { executablePath: process.env.PW_EXECUTABLE } : {});
const results = [];
try {
  /** Ask for every hosted model from a page on `origin`; `host` decides what the media host says. */
  async function ask(origin, host) {
    const context = await browser.newContext();
    const hostAsks = [];
    await context.route(`${origin}/**`, (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === '/4d/walk/index.html') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hosted</title>' });
      if (pathname === '/4d/walk/js/published-assets.js') return route.fulfill({ contentType: 'text/javascript', body: moduleSource });
      if (pathname === '/4d/data/hosted-assets.json') return route.fulfill({ contentType: 'application/json', body: catalogue });
      return route.fulfill({ status: 404, body: 'not in a deployed tree' });
    });
    if (host) await context.route(`${base}**`, (route) => { hostAsks.push(route.request().url()); return host(route); });
    else context.on('request', (request) => { if (request.url().startsWith(base)) hostAsks.push(request.url()); });
    const page = await context.newPage();
    await page.goto(`${origin}/4d/walk/index.html`);
    const out = await page.evaluate(async (rels) => {
      const m = await import('./js/published-assets.js');
      const rows = [];
      for (const rel of rels) {
        const started = performance.now();
        try {
          const bytes = await m.fetchPublishedAssetBytes(new URL(`../${rel}`, document.baseURI).href, { cache: 'no-cache' });
          rows.push({ rel, bytes: bytes.byteLength, sha256: await m.assetSha256(bytes), ms: Math.round(performance.now() - started) });
        } catch (error) { rows.push({ rel, error: error.message }); }
      }
      return { rows, stats: { host: m.hostedAssets.host, site: m.hostedAssets.site, failed: [...m.hostedAssets.failed] } };
    }, Object.keys(assets));
    await context.close();
    return { ...out, hostAsks };
  }
  const fromSite = (route) => {
    const rel = Object.keys(assets).find((r) => route.request().url() === base + assets[r].media);
    return rel ? route.fulfill({ status: 200, body: readFileSync(path.join(site, rel)),
      headers: { 'content-type': 'model/gltf-binary', 'access-control-allow-origin': '*' } })
      : route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } });
  };

  for (const origin of config.origins) {
    const got = await ask(origin, live ? null : fromSite);
    for (const row of got.rows) {
      assert.equal(row.error, undefined, `${origin}: ${row.rel} did not arrive from the media host: ${row.error}`);
      assert.equal(row.bytes, assets[row.rel].bytes);
      assert.equal(row.sha256, assets[row.rel].sha256);
    }
    assert.equal(got.stats.host, got.rows.length, `${origin}: every model came from the media host`);
    assert.equal(got.stats.site, 0);
    assert.deepEqual(got.hostAsks, Object.values(assets).map((a) => base + a.media));
    results.push({ origin, from: live ? 'the media host' : 'a stand-in for it', rows: got.rows });
  }
  if (!live) {
    const origin = config.origins[0];
    // A rate limit, with CORS: a named failure carrying both reasons.
    let got = await ask(origin, (route) => route.fulfill({ status: 429, headers: { 'access-control-allow-origin': '*' } }));
    for (const row of got.rows) assert.match(row.error ?? '', /media host did not serve it \(HTTP 429\) and this site holds no copy \(404/);
    // An answer the browser refuses to hand over (no CORS header): the same, and no bytes.
    got = await ask(origin, (route) => route.fulfill({ status: 200, body: 'no cors header' }));
    for (const row of got.rows) assert.match(row.error ?? '', /media host did not serve it/);
    // Other bytes under the right address: never parsed.
    got = await ask(origin, (route) => route.fulfill({ status: 200, body: 'an error page',
      headers: { 'access-control-allow-origin': '*' } }));
    for (const row of got.rows) assert.match(row.error ?? '', /its bytes are not the listed ones/);
    assert.equal(got.stats.host, 0);
  }
} finally { await browser.close(); }
for (const r of results) for (const row of r.rows)
  console.log(`${r.origin}: ${row.rel} from ${r.from}, ${row.bytes} bytes at its hash, ${row.ms} ms`);
console.log(`test_hosted_assets_browser: ok (${live ? 'live' : 'stood in, with a refusing host, a host without CORS and wrong bytes'})`);
