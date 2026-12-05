#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4015 (the owner, 2026-12-04: "What else is missing from the 1870 map? If we have streets missing
// that should be there we should be adding them"; West Side first). The 1871 city between Halsted and
// Western, Division and Twenty-second: street-level views on streets the 1870 map prints and the Map
// drawn over the West Side, whole and close up (names). Readings of the streets laid there.
//   QA_OUT=/tmp/west node tools/qa_west_streets_t4015.mjs      (QA_DESKTOP=1 for 1280x800)
//   QA_BEFORE=1: the same views with origin/dev's files (the "before" pictures).
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'no5-3830');
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP, before = !!process.env.QA_BEFORE;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream' };
// QA_BEFORE: every file this branch changed is served as origin/dev has it (a file it added is missing).
const { execFileSync } = await import('node:child_process');
const devFiles = before ? new Set(execFileSync('git', ['diff', '--name-only', 'origin/dev', '--', '.'], { cwd: root, encoding: 'utf8' }).split('\n')
  .filter(Boolean).map((f) => f.replace(/^chicago\/4d\//, ''))) : new Set();
for (const f of execFileSync('git', ['ls-files', '--others', '--exclude-standard', '--', '.'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean)) if (before) devFiles.add(f);
const server = http.createServer((req, res) => {
  let p = path.join(site, decodeURIComponent(req.url.split('?')[0]));
  const rel = path.relative(root, p).split(path.sep).join('/');
  if (devFiles.has(rel)) {
    try {
      const body = execFileSync('git', ['show', `origin/dev:chicago/4d/${rel}`], { cwd: root, maxBuffer: 1 << 30 });
      res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); res.end(body);
    } catch { res.writeHead(404); res.end('missing'); }
    return;
  }
  try {
    if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const viewport = desktop ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: !desktop, hasTouch: !desktop });
const page = await context.newPage(); page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const tag = `${desktop ? 'desktop' : 'phone'}${before ? '-before' : ''}`;
const fail = [];
const frames = (n) => page.evaluate((n) => { const a = window.__chicago4d; for (let i = 0; i < n; i++) a.step(); }, n);
const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
const play = async (rounds) => { for (let i = 0; i < rounds; i++) { await frames(4); await settle(250); } };
const still = (on) => page.evaluate((on) => window.__chicago4d.setAnimationHold?.(on), on);
const shot = async (name) => {
  await still(true); await frames(2);
  const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
  await still(false); console.log('  wrote', file);
};
const look = (e, n, te, tn, pitch = -6) => page.evaluate(({ e, n, te, tn, pitch }) => {
  const yaw = ((Math.atan2(te - e, tn - n) * 180) / Math.PI + 360) % 360;
  window.__chicago4d.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: pitch });
}, { e, n, te, tn, pitch });
// The Map's own drawing of a window of the field (navigation.drawView), saved as a picture.
const mapShot = async (name, view, w) => {
  const h = Math.round(w * (view.nMax - view.nMin) / (view.eMax - view.eMin));
  const url = await page.evaluate(({ view, w, h }) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    window.__chicago4d.navigation.drawView(c.getContext('2d'), view, w, h);
    return c.toDataURL('image/png');
  }, { view, w, h });
  const file = path.join(out, `${tag}-${name}.png`);
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); console.log('  wrote', file);
};
const VIEWS = [
  ['1-ann-street-north-from-lake', [-1565.0, -150.0, -1565.0, 120.0, -3]],
  ['2-pauline-street-south-from-tyler', [-2595.0, -1240.0, -2595.0, -1480.0, -3]],
  ['3-lytle-street-by-vernon-park', [-1700.0, -1640.0, -1700.0, -1900.0, -3]],
  ['4-robey-street-north-from-madison', [-3214.0, -600.0, -3214.0, -300.0, -3]],
];
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await page.evaluate(() => window.__chicago4d.welcome?.enter?.('spawn'));
  await play(3);
  const rows = await page.evaluate(() => (window.__chicago4d.contextCity?.streetRows?.() ?? []).map((r) => r.name ?? null));
  const want = ['North Ann Street', 'South Pauline Street', 'South Lytle Street', 'North Robey Street', 'Southwestern Avenue'];
  const have = want.filter((n) => rows.includes(n));
  console.log('  streets:', rows.length, 'west names found:', have.join(', '));
  if (!before && have.length !== want.length) fail.push(`west streets missing: ${want.filter((n) => !have.includes(n)).join(', ')}`);
  for (const [name, [e, n, te, tn, p]] of VIEWS) { await look(e, n, te, tn, p); await play(4); await shot(name); }
  await mapShot('5-map-west-side', { eMin: -4150, eMax: -700, nMin: -2550, nMax: 1950 }, 900);
  await mapShot('6-map-near-west-side-close', { eMin: -2000, eMax: -1250, nMin: -1950, nMax: -1350 }, 900);
} catch (e) { errors.push(String(e)); }
await browser.close(); server.close();
const bad = [...fail, ...errors];
fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify({ fail, errors }, null, 2));
console.log(bad.length ? `FAIL ${tag}\n  ${bad.slice(0, 6).join('\n  ')}` : `PASS ${tag}`);
process.exit(bad.length ? 1 : 0);
