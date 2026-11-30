#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// The owner, 2026-11-29: "is there anything from the jaunts ... that should also be in the great
// fire roaming? please add anything". The Great Fire jaunt's stop scenes in free roam: at the barn
// once it has caught (9:00; free roam opens at 8:57 with nobody out yet), at the Court House (1:30, its own runaway and load alight the street's only
// traffic), at the Sherman House (2:05) and at State Street (8:00). At each, the stop scene's
// reading (its cast drawn, its teams taken), the street plan giving way, and a page screenshot
// from the stand.
//   QA_OUT=/tmp/fstops node tools/qa_fire_stops_t3816.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'fire-stops-3816');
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
const play = async (rounds) => { for (let i = 0; i < rounds; i++) { await frames(4); await settle(250); } };
const hold = () => page.evaluate(() => { const b = document.querySelector('.fire-clock'); if (b?.dataset.running === 'yes') b.querySelector('.fire-clock-play').click(); });
const shot = async (name) => { const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 86 }); console.log('  wrote', file); };
const read = () => page.evaluate(() => {
  const a = window.__chicago4d, s = a.fireRoam?.scenes;
  return { time: document.querySelector('.fire-clock-time')?.textContent ?? null, plan: s?.plan ?? null,
    stop: s?.stop ? { id: s.stop.id, clock: s.stop.clock, cast: s.stop.cast.length, drawn: s.stop.cast.filter((c) => c.drawn).length, teams: (s.stop.teams ?? []).map((t) => [t.team, t.taken]) } : null,
    street: { cast: (s?.cast ?? []).length, teams: (s?.teams ?? []).length } };
});
async function at(name, want) {
  let r = await read();
  for (let i = 0; i < 40 && !(r.stop?.id === want && r.stop.drawn >= Math.min(3, r.stop.cast)); i++) { await play(5); r = await read(); }
  console.log(`  ${name}:`, JSON.stringify(r));
  if (r.stop?.id !== want) fail.push(`${name}: the stop scene is ${r.stop?.id}, not ${want}`);
  else if (r.stop.drawn < 1) fail.push(`${name}: nobody of the stop scene drawn`);
  if (r.stop?.id === want && r.stop.teams.length && r.street.teams) fail.push(`${name}: the street's traffic beside the stop's own teams`);
  await play(4);
  await page.evaluate(() => window.__chicago4d.fire.warm(8));
  await shot(name);
  return r;
}
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await page.click('#welcome-fire');
  await page.waitForSelector('.fire-clock', { timeout: 300000 });
  await hold(); await play(4);
  const early = await read();
  console.log('  before the barn catches:', JSON.stringify(early));
  if (early.stop) fail.push('the barn\'s neighbours are out before it catches');
  for (const [moment, want, name] of [['oleary-barn', 'oleary-barn', '1-barn'], ['court-house', 'court-house', '2-court-house'], ['sherman-house', 'sherman-house', '3-sherman-house'], ['state-street', 'state-street', '4-state-street']]) {
    const has = await page.evaluate((m) => !!document.querySelector(`.fire-clock-moments option[value="${m}"]`), moment);
    if (!has) { fail.push(`no moment ${moment}`); continue; }
    await page.selectOption('.fire-clock-moments', moment);
    await hold();
    await at(name, want);
  }
  // Away from every stop: no stop scene.
  await page.click('.fire-clock-go:nth-of-type(2)');
  await hold(); await play(8);
  const r = await read();
  console.log('  at the edge:', JSON.stringify(r));
  await page.click('.fire-clock-leave');
  await play(4);
  const left = await read();
  if (left.stop) fail.push('Leave left the stop scene');
} catch (e) { errors.push(String(e)); }
await browser.close(); server.close();
const bad = [...fail, ...errors];
fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify({ fail, errors }, null, 2));
console.log(bad.length ? `FAIL ${tag}\n  ${bad.slice(0, 6).join('\n  ')}` : `PASS ${tag}`);
process.exit(bad.length ? 1 : 0);
