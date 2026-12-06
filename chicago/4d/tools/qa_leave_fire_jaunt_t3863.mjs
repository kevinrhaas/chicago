#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-3863 (the owner, 2026-12-05: "i left the great fire and then it says i am at before the fire
// and the date is not right") — leaving the Great Fire jaunt part way, with the visitor's own
// Season summer (the chip then read 07.15 while Free roam marked "Before the fire, Sunday 8
// October" Now). Driven as a visitor does it: the jaunt to a stop, End, back to the town, the
// Navigator's Jaunts > Free roam tab; then Before the fire from there. Page screenshots and the
// chip's day, the roam marked Now and the fire time at each step.
//   QA_DESKTOP=1 QA_OUT=/tmp/leave node tools/qa_leave_fire_jaunt_t3863.mjs
//   QA_STOP=11   the stop left (0-based; 11 is Harrison Street, 10 AM Monday)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'leave-fire-jaunt-3863');
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP;
const STOP = Number(process.env.QA_STOP ?? 11);
const tagName = process.env.QA_TAG || 'after';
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
// The owner's own Season was summer: the town's day is then 15 July 1871.
await context.addInitScript(() => { try { localStorage.setItem('chicago4d.settings', JSON.stringify({ season: 'summer' })); } catch { /* none */ } });
const page = await context.newPage(); page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const tag = `${desktop ? 'desktop' : 'phone'}-${tagName}`;
const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
const frames = (n) => page.evaluate((n) => { const a = window.__chicago4d; for (let i = 0; i < n; i++) a.step(); }, n);
const shot = async (name) => { await frames(2); const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 86 }); console.log('  wrote', file); };
const reading = () => page.evaluate(() => {
  const a = window.__chicago4d, chip = document.getElementById('year-badge');
  const roams = [...document.querySelectorAll('.nav-roams .nav-roam-choice')].map((b) => ({ id: b.dataset.roam, sub: b.querySelector('span')?.textContent, now: b.getAttribute('aria-current') === 'true' }));
  return { chip: chip?.innerText.replace(/\s+/g, ' ').trim(), navDate: document.getElementById('nav-date')?.textContent ?? null, sunDate: a.season?.sunDate, season: a.season?.current, own: a.season?.own,
    fire: a.fire.time(), fireBar: !!document.querySelector('.fire-clock:not(.after-fire)'), afterBar: !!document.querySelector('.after-fire'),
    mode: a.timeNav?.mode, jaunt: a.jaunts.state?.jaunt?.id ?? null, now: roams.filter((r) => r.now).map((r) => r.id), roams };
});
const roamTab = async () => {
  await page.evaluate(async () => { const a = window.__chicago4d; await a.navigator.select('jaunts'); a.jauntsApp.segment('roam'); a.step(); });
  await settle(800);
};
const fail = [];
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 1800000, polling: 1000 });
  console.log('booted');
  await page.evaluate(async () => { const a = window.__chicago4d; for (let i = 0; i < 40 && a.welcome.state !== 'world'; i++) { a.welcome.enter('spawn'); await new Promise((r) => setTimeout(r, 500)); } });
  await page.evaluate(() => { document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click(); });
  await page.evaluate(() => window.__chicago4d.jaunts.start('the-great-fire', { mode: 'instantly' }));
  const reach = async (label) => {
    for (let i = 0; i < 900; i++) {
      const phase = await page.evaluate(() => window.__chicago4d.jaunts.state?.phase);
      if (phase === 'atStop') return;
      if (i % 15 === 0) console.log(`  ${label}: ${phase}`);
      await settle(1000);
    }
    throw new Error(`${label}: never reached the stop`);
  };
  await reach('start');
  const stopId = await page.evaluate((i) => window.__chicago4d.jaunts.state.jaunt.stops[i]?.id, STOP);
  if (STOP > 0) { await page.evaluate((id) => { const a = window.__chicago4d; a.jaunts.jump(id); a.jaunts.straight(); }, stopId); await reach(stopId); }
  await settle(4000);
  console.log('  at the stop:', JSON.stringify(await reading()));
  await shot('1-at-stop');
  // End (the panel's End, past its check), then back to the town from the Jaunts menu it opens.
  await page.evaluate(() => window.__chicago4d.jaunts.end());
  await settle(6000);
  await page.evaluate(async () => { const a = window.__chicago4d; for (let i = 0; i < 20 && a.welcome.state !== 'world'; i++) { a.welcome.close?.(); await new Promise((r) => setTimeout(r, 500)); } });
  await settle(8000);
  await roamTab();
  const left = await reading();
  console.log('  left:', JSON.stringify(left));
  await shot('2-left-jaunt');
  // Then Before the fire from the same tab.
  await page.evaluate(() => document.querySelector('.nav-roams .nav-roam-choice[data-roam="before"]')?.click());
  await settle(8000);
  await roamTab();
  const before = await reading();
  console.log('  before the fire:', JSON.stringify(before));
  await shot('3-before-the-fire');
  if (tagName === 'after') {
    if (!left.fireBar || left.now[0] !== 'fire') fail.push(`left the jaunt: not on the fire night (${JSON.stringify(left.now)}, fire ${left.fire})`);
    // (A phone's chip shows no day; the sun's day is what the chip and the Navigator name.)
    if (left.fire && left.sunDate !== left.fire.slice(0, 10)) fail.push(`left the jaunt: the day ${left.sunDate} is not the fire's ${left.fire}`);
    if (before.now[0] !== 'before' || before.fireBar || before.fire) fail.push(`Before the fire did not leave the fire: ${JSON.stringify(before)}`);
    if (before.sunDate !== '1871-07-15') fail.push(`Before the fire: the day ${before.sunDate} is not the visitor's 15 July`);
    if (!/15 July/.test(before.roams.find((r) => r.id === 'before')?.sub ?? '')) fail.push(`Before the fire's card does not name 15 July: ${JSON.stringify(before.roams)}`);
  }
} catch (err) { fail.push(String(err?.stack ?? err)); }
if (errors.length) fail.push(`page errors: ${errors.join(' | ')}`);
await browser.close(); server.close();
console.log(fail.length ? `QA LEAVE FIRE JAUNT FAIL\n  ${fail.join('\n  ')}` : 'QA LEAVE FIRE JAUNT PASS');
process.exit(fail.length ? 1 : 0);
