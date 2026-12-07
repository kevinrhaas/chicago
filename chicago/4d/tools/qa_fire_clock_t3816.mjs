#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-3816 — the Great Fire in free roam (fire-clock.js, fire-clock-view.js), driven as a visitor
// does it: Home's "The Great Fire" choice, the clock bar over the town at the barn, the clock
// run on, a moment chosen, Go to the fire's edge. Page screenshots (the bar is page, not canvas)
// at each step, and the bar's own reading. Boots the source tree (or SMOKE_ROOT's site).
//   QA_DESKTOP=1 QA_OUT=/tmp/fclock node tools/qa_fire_clock_t3816.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'fire-clock-3816');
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
const tag = desktop ? 'desktop' : 'phone';
const fail = [];
const frames = (n) => page.evaluate((n) => { const a = window.__chicago4d; for (let i = 0; i < n; i++) a.step(); }, n);
const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
const reading = () => page.evaluate(() => {
  const bar = document.querySelector('.fire-clock');
  const a = window.__chicago4d;
  return { bar: !!bar, time: bar?.querySelector('.fire-clock-time')?.textContent ?? null, line: bar?.querySelector('.fire-clock-line')?.textContent ?? null,
    speed: bar?.querySelector('.fire-clock-speed')?.textContent ?? null, running: bar?.dataset.running ?? null,
    fire: a.fire.time(), at: { e: Math.round(a.walker.state.e), n: Math.round(a.walker.state.n) },
    snapshot: (({ burning, collapsing, burnt } = {}) => ({ burning, collapsing, burnt }))(a.fire.snapshot()?.counts ?? a.fire.snapshot() ?? {}),
    barBox: bar ? (({ x, y, width, height }) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(width), h: Math.round(height) }))(bar.getBoundingClientRect()) : null };
});
const shot = async (name) => { const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 86 }); console.log('  wrote', file); };
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  const shown = await page.evaluate(() => { const b = document.getElementById('welcome-fire'); return !!b && !b.hidden && b.getClientRects().length > 0; });
  if (!shown) fail.push('Home shows no Great Fire choice in 1871');
  await shot('1-home');
  await page.click('#welcome-fire');
  await page.waitForSelector('.fire-clock', { timeout: 300000 });
  for (let i = 0; i < 10; i++) { await frames(3); await settle(300); }
  let r = await reading(); console.log('  at the barn:', JSON.stringify(r));
  if (!r.bar || !/Sunday 8 October, 8:5\d pm/.test(r.time ?? '')) fail.push(`the clock does not start before nine on Sunday: ${r.time}`);
  // The 2026-12-05 playtest: at real time the fire takes 26 hours; free roam opens at a minute a second.
  if (r.running !== 'yes' || r.speed !== 'A minute a second') fail.push(`not running at a minute a second: ${r.running} ${r.speed}`);
  if (Math.hypot(r.at.e + 311, r.at.n + 1962) > 5) fail.push(`not at the barn: ${JSON.stringify(r.at)}`);
  await shot('2-barn-start');
  // On a quarter hour: the barn alight; on another half hour, its block.
  await page.click('.fire-clock-step[aria-label="On a quarter hour"]');
  await page.evaluate(() => window.__chicago4d.fire.warm(8));
  for (let i = 0; i < 6; i++) { await frames(3); await settle(300); }
  r = await reading(); console.log('  a quarter hour on:', JSON.stringify(r));
  if (!/9:1\d pm/.test(r.time ?? '')) fail.push(`a quarter hour on did not move the clock to 9:1x: ${r.time}`);
  await shot('3-barn-burning');
  await page.click('.fire-clock-step[aria-label="On a quarter hour"]');
  await page.click('.fire-clock-step[aria-label="On a quarter hour"]');
  await page.evaluate(() => window.__chicago4d.fire.warm(8));
  for (let i = 0; i < 6; i++) { await frames(3); await settle(300); }
  r = await reading(); console.log('  three quarters on:', JSON.stringify(r));
  if (!/9:4\d pm/.test(r.time ?? '')) fail.push(`two more quarter hours did not move the clock to 9:4x: ${r.time}`);
  await shot('3b-block-burning');
  // Faster twice: a minute a second.
  await page.click('.fire-clock-step[aria-label="Faster"]');
  await page.click('.fire-clock-step[aria-label="Faster"]');
  r = await reading();
  if (r.speed !== 'A minute a second') fail.push(`faster twice is not a minute a second: ${r.speed}`);
  // A moment: the Court House at 1:30, then the fire's edge from there.
  await page.selectOption('.fire-clock-moments', 'court-house');
  for (let i = 0; i < 8; i++) { await frames(3); await settle(400); }
  r = await reading(); console.log('  the Court House:', JSON.stringify(r));
  if (!/Monday 9 October, 1:3\d am/.test(r.time ?? '')) fail.push(`the Court House moment is not 1:30 Monday: ${r.time}`);
  if (Math.hypot(r.at.e - 580, r.at.n + 408) > 40) fail.push(`not at the Court House: ${JSON.stringify(r.at)}`);
  await page.evaluate(() => window.__chicago4d.fire.warm(8));
  await shot('4-court-house');
  await page.click('.fire-clock-go:nth-of-type(2)');
  for (let i = 0; i < 8; i++) { await frames(3); await settle(400); }
  r = await reading(); console.log('  the fire\'s edge:', JSON.stringify(r));
  if (!/minute/.test(r.line ?? '')) fail.push(`the edge line says no minutes: ${r.line}`);
  await page.evaluate(() => window.__chicago4d.fire.warm(8));
  await shot('5-edge');
  // Leave: the fire out, the bar gone.
  await page.click('.fire-clock-leave');
  await settle(1500);
  r = await reading();
  if (r.bar || r.fire !== null) fail.push(`Leave left the bar or the fire: ${JSON.stringify(r)}`);
} catch (e) { errors.push(String(e)); }
await browser.close(); server.close();
const bad = [...fail, ...errors];
fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify({ fail, errors }, null, 2));
console.log(bad.length ? `FAIL ${tag}\n  ${bad.slice(0, 6).join('\n  ')}` : `PASS ${tag}`);
process.exit(bad.length ? 1 : 0);
