#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-3863 — the burnt district in the days after the Great Fire, in free roam (after-fire.js,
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
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'after-fire-3863');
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
  const home = await page.evaluate(() => {
    const vis = (id) => { const b = document.getElementById(id); return !!b && !b.hidden && b.getClientRects().length > 0; };
    const g = document.querySelector('.welcome-roams'), box = (el) => el?.getBoundingClientRect();
    const roams = ['home-roam', 'welcome-fire', 'welcome-after-fire'].map((id) => box(document.getElementById(id)));
    const jaunt = box(document.getElementById('welcome-jaunts')), goTo = box(document.getElementById('welcome-explore'));
    return { shown: ['home-roam', 'welcome-fire', 'welcome-after-fire'].every(vis), inGroup: ['home-roam', 'welcome-fire', 'welcome-after-fire'].every((id) => g?.contains(document.getElementById(id))),
      oneRow: roams.every((r) => Math.abs(r.top - roams[0].top) < 2), under: roams[0].top > Math.max(jaunt.bottom, goTo.bottom) - 1,
      pair: Math.abs(jaunt.top - goTo.top) < 2, head: document.getElementById('welcome-roams-head')?.textContent ?? null,
      words: ['home-roam', 'welcome-fire', 'welcome-after-fire'].map((id) => document.querySelector(`#${id} strong`)?.textContent) };
  });
  console.log('  Home:', JSON.stringify(home));
  if (!home.shown || !home.inGroup || !home.oneRow || !home.under || !home.pair) fail.push(`1871 Home does not group the three roams under Jaunt and Go to: ${JSON.stringify(home)}`);
  await shot('1-home');
  await page.click('#welcome-after-fire');
  await page.waitForSelector('.after-fire', { timeout: 900000 });
  await run(12);
  let r = await reading(); console.log('  opened:', JSON.stringify(r));
  if (!/Wednesday 11 October, 10:0\d am/.test(r.time ?? '')) fail.push(`the day clock does not open on Wednesday morning: ${r.time}`);
  if (!r.active || r.fire !== '1871-10-11T10:00') fail.push(`the fire time is not the Wednesday: ${r.fire}`);
  if (!/burnt district/.test(r.line ?? '')) fail.push(`the line does not say the burnt district: ${r.line}`);
  if (!(r.ruins?.rubble > 0)) fail.push(`no rubble at the Court House: ${JSON.stringify(r.ruins)}`);
  if (!(r.coal > 0)) fail.push('no coal heaps alight');
  await shot('2-court-house');
  for (const id of PLACES.filter((p) => p !== 'court-house')) {
    await page.selectOption('.after-fire-places', id);
    await run(10);
    r = await reading();
    // The staged people load their figures a moment after the plan (slow on a software renderer).
    for (let k = 0; k < 14 && r.cast === 0 && r.plan?.kind !== 'none'; k++) { await run(2); r = await reading(); }
    console.log(`  ${id}:`, JSON.stringify(r));
    if (id === 'kerfoot' && (!r.ruins?.kerfoot || r.plan?.kind !== 'kerfoot')) fail.push(`Kerfoot's shanty or its gathering not there: ${JSON.stringify(r)}`);
    await shot(`3-${id}`);
  }
  // An hour on, a day on.
  await page.click('.fire-clock-step[aria-label="On an hour"]');
  await run(4);
  r = await reading();
  if (!/11:0\d am/.test(r.time ?? '')) fail.push(`an hour on did not move the clock to 11: ${r.time}`);
  await page.click('.fire-clock-step[aria-label="On a day"]');
  await run(4);
  r = await reading(); console.log('  a day on:', JSON.stringify(r));
  if (!/Thursday 12 October/.test(r.time ?? '')) fail.push(`a day on is not Thursday: ${r.time}`);
  await shot('4-thursday');
  await page.click('.after-fire .fire-clock-leave');
  await settle(1500);
  r = await reading();
  if (r.bar || r.active || r.fire !== null) fail.push(`Leave left the bar or the fire: ${JSON.stringify(r)}`);
} catch (e) { errors.push(String(e)); }
await browser.close(); server.close();
const bad = [...fail, ...errors];
fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify({ fail, errors }, null, 2));
console.log(bad.length ? `FAIL ${tag}\n  ${bad.slice(0, 6).join('\n  ')}` : `PASS ${tag}`);
process.exit(bad.length ? 1 : 0);
