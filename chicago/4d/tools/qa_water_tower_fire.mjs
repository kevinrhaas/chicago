#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// The owner, 2026-11-29: "the water tower burning I did not think it burned". The fire in free
// roam at the Water Works moment (3:20) and later, looking at the Water Tower from the Water
// Works stand and from Chicago Avenue: the works' roof alight across Pine Street, the tower and
// its open ground round it without flames. QA_BEFORE=1 serves dev's fire file (the grounds
// still burning) for the picture before.
//   QA_OUT=/tmp/tower node tools/qa_water_tower_fire.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'water-tower-fire');
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream' };
const server = http.createServer((req, res) => {
  let p = path.join(site, decodeURIComponent(req.url.split('?')[0]));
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
const tag = `${desktop ? 'desktop' : 'phone'}${process.env.QA_BEFORE ? '-before' : ''}`;
const fail = [];
const frames = (n) => page.evaluate((n) => { const a = window.__chicago4d; for (let i = 0; i < n; i++) a.step(); }, n);
const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
const play = async (rounds) => { for (let i = 0; i < rounds; i++) { await frames(4); await settle(250); } };
const hold = () => page.evaluate(() => { const b = document.querySelector('.fire-clock'); if (b?.dataset.running === 'yes') b.querySelector('.fire-clock-play').click(); });
const shot = async (name) => { const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 86 }); console.log('  wrote', file); };
// The tower's centre (data/fire/1871.json spared `water_tower`), and the works' front across Pine Street.
const TOWER = [1133.8, 1154.9];
const look = (from, pitch = 6) => page.evaluate(({ from, T, pitch }) => {
  const a = window.__chicago4d, yaw = ((Math.atan2(T[0] - from[0], T[1] - from[1]) * 180) / Math.PI + 360) % 360;
  a.walker.teleport({ local_e: from[0], local_n: from[1], yaw_deg: yaw, pitch_deg: pitch });
}, { from, T: TOWER, pitch });
// What city-fire has alight within 30 m of the tower's centre, by its own reading.
const near = () => page.evaluate((T) => {
  const a = window.__chicago4d, d = a.fire.alightNear?.(T[0], T[1]);
  return { time: document.querySelector('.fire-clock-time')?.textContent, alightM: Number.isFinite(d) ? Math.round(d) : null };
}, TOWER);
if (process.env.QA_BEFORE) {
  const { execSync } = await import('node:child_process');
  const old = execSync('git show origin/dev:chicago/4d/data/fire/1871.json', { cwd: root, maxBuffer: 64 << 20 });
  await page.route('**/data/fire/1871.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: old }));
}
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await page.click('#welcome-fire');
  await page.waitForSelector('.fire-clock', { timeout: 300000 });
  await hold();
  await page.selectOption('.fire-clock-moments', 'water-works');
  await hold();
  for (const [step, name] of [[1, '3-35'], [2, '3-50']]) {
    await page.click('.fire-clock-step[aria-label="On a quarter hour"]');
    await play(6);
    await page.evaluate(() => window.__chicago4d.fire.warm(8));
    // From the Water Works stand, south-west of the tower, and from Chicago Avenue west of it.
    await look([1090, 1100], 8); await play(4); await shot(`${step}-${name}-from-the-stand`);
    await look([1095, 1150], 10); await play(4); await shot(`${step}-${name}-from-the-west`);
    const r = await near();
    console.log(`  ${name}:`, JSON.stringify(r));
    if (!process.env.QA_BEFORE && r.alightM !== null && r.alightM < 12) fail.push(`${name}: something alight ${r.alightM} m from the tower's centre`);
  }
} catch (e) { errors.push(String(e)); }
await browser.close(); server.close();
const bad = [...fail, ...errors];
fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify({ fail, errors }, null, 2));
console.log(bad.length ? `FAIL ${tag}\n  ${bad.slice(0, 6).join('\n  ')}` : `PASS ${tag}`);
process.exit(bad.length ? 1 : 0);
