#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-3863 — 1871's three roams reached from inside one another: the Navigator's Free roam tab
// lists Before the fire, The Great Fire and After the fire, the one the visitor is in marked Now;
// each switches the roam (its bar, the fire time). Before: the welcome's Before the fire, then
// the Navigator to the fire, to the days after, and back. Page screenshots at each step.
//   QA_DESKTOP=1 QA_OUT=/tmp/roams node tools/qa_roam_switch_t3863.mjs
// (Shares the boot of qa_after_fire_t3863.mjs.)
// Was: the burnt district in the days after the Great Fire, in free roam (after-fire.js,
// after-fire-view.js, fire-ruins.js), driven as a visitor does it: 1871 Home's three roams
// together under Jaunt and Go to, "After the fire", the day clock over the ruins on the Wednesday
// morning, the places gone to one by one (the Court House, Kerfoot's shanty, the Tribune
// building, the coal heaps by the river ...), an hour on and a day on, and Leave, which gives back
// the city before the fire. Page screenshots at each step and the roam's own reading. Boots the
// source tree (or SMOKE_ROOT's site).
//   QA_DESKTOP=1 QA_OUT=/tmp/after node tools/qa_after_fire_t3863.mjs
//   QA_PLACES=court-house,kerfoot   only those places
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'roam-switch-3863');
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP;
const PLACES = (process.env.QA_PLACES || 'court-house,kerfoot,tribune,coal,water-works').split(',').filter(Boolean);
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
const page = await context.newPage(); page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const tag = desktop ? 'desktop' : 'phone';
const fail = [];
const frames = (n) => page.evaluate((n) => { const a = window.__chicago4d; for (let i = 0; i < n; i++) a.step(); }, n);
const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
const reading = () => page.evaluate(() => {
  const bar = document.querySelector('.after-fire');
  const a = window.__chicago4d, s = a.postFire?.snapshot?.() ?? {};
  return { bar: !!bar, time: bar?.querySelector('.fire-clock-time')?.textContent ?? null, line: bar?.querySelector('.fire-clock-line')?.textContent ?? null,
    fire: a.fire.time(), at: { e: Math.round(a.walker.state.e), n: Math.round(a.walker.state.n) }, active: !!a.postFire?.active,
    ruins: s.ruins ?? null, plan: s.scenes?.plan ?? null, cast: (s.scenes?.cast ?? []).filter((c) => c.drawn).length, crowd: s.crowd?.people ?? null,
    coal: a.postFire?.coalHeaps?.().length ?? null };
});
const shot = async (name) => { const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 86 }); console.log('  wrote', file); };
const run = async (n = 10) => { for (let i = 0; i < n; i++) { await frames(3); await settle(400); } await page.evaluate(() => window.__chicago4d.fire.warm?.(6)); await frames(2); };
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 1800000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await page.evaluate(() => { const a = window.__chicago4d; document.getElementById('home-roam')?.click(); document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click(); a.step(); });
  await settle(1500);
  const roamTab = async () => {
    await page.evaluate(async () => { const a = window.__chicago4d; await a.navigator.select('jaunts'); a.jauntsApp.segment('roam'); a.step(); });
    await settle(500);
    return page.evaluate(() => [...document.querySelectorAll('.nav-roams .nav-roam-choice')].map((b) => ({
      id: b.dataset.roam, text: b.querySelector('strong')?.textContent, now: b.getAttribute('aria-current') === 'true', shown: b.getClientRects().length > 0 })));
  };
  const state = () => page.evaluate(() => ({ fireBar: !!document.querySelector('.fire-clock:not(.after-fire)'), afterBar: !!document.querySelector('.after-fire'),
    fire: window.__chicago4d.fire.time() }));
  const expectNow = (list, id, step) => {
    const now = list.filter((r) => r.now).map((r) => r.id);
    if (list.length !== 3 || !list.every((r) => r.shown)) fail.push(`${step}: the Free roam tab does not show the three roams: ${JSON.stringify(list)}`);
    if (now.length !== 1 || now[0] !== id) fail.push(`${step}: the roam marked Now is ${now.join(',') || 'none'}, not ${id}`);
  };
  let list = await roamTab(); console.log('  before:', JSON.stringify(list));
  expectNow(list, 'before', 'Before the fire');
  await shot('1-before-tab');
  await page.click('.nav-roam-choice[data-roam="fire"]');
  await page.waitForSelector('.fire-clock:not(.after-fire)', { timeout: 900000 });
  await frames(4); await settle(1000);
  let st = await state(); console.log('  fire:', JSON.stringify(st));
  if (!st.fireBar || st.afterBar || !st.fire) fail.push(`The Great Fire did not open: ${JSON.stringify(st)}`);
  list = await roamTab(); expectNow(list, 'fire', 'The Great Fire');
  await shot('2-fire-tab');
  await page.click('.nav-roam-choice[data-roam="after"]');
  await page.waitForSelector('.after-fire', { timeout: 900000 });
  await frames(4); await settle(1500);
  st = await state(); console.log('  after:', JSON.stringify(st));
  if (st.fireBar || !st.afterBar || !/^1871-10-11T10:0/.test(st.fire ?? '')) fail.push(`After the fire did not take over from the fire: ${JSON.stringify(st)}`);
  list = await roamTab(); expectNow(list, 'after', 'After the fire');
  await shot('3-after-tab');
  await page.click('.nav-roam-choice[data-roam="before"]');
  await settle(2000);
  st = await state(); console.log('  back before:', JSON.stringify(st));
  if (st.fireBar || st.afterBar || st.fire !== null) fail.push(`Before the fire did not give back the city before it: ${JSON.stringify(st)}`);
  list = await roamTab(); expectNow(list, 'before', 'Back before the fire');
  await shot('4-before-again');
} catch (e) { errors.push(String(e)); }
await browser.close(); server.close();
const bad = [...fail, ...errors];
fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify({ fail, errors }, null, 2));
console.log(bad.length ? `FAIL ${tag}\n  ${bad.slice(0, 6).join('\n  ')}` : `PASS ${tag}`);
process.exit(bad.length ? 1 : 0);
