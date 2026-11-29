#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-3816, third part — the fire night's scenes about the visitor in free roam, on a loop
// (fire-scenes.js, played by a jaunt stage of its own), driven as a visitor does it: Home's
// "The Great Fire", the clock on a quarter hour (DeKoven Street with the fire half an hour off),
// the Court House at 1:30, the fire's edge, and a burning street. At each, the plan and the
// stage's own reading, and a page screenshot looking along the street at the nearest of the
// people passing. Then the loop: the same people back at the head of their stretch.
//   QA_DESKTOP=1 QA_OUT=/tmp/fscenes node tools/qa_fire_scenes_t3816.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'fire-scenes-3816');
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
const scenes = () => page.evaluate(() => {
  const a = window.__chicago4d, s = a.fireRoam?.scenes;
  return { time: document.querySelector('.fire-clock-time')?.textContent ?? null, at: { e: Math.round(a.walker.state.e), n: Math.round(a.walker.state.n) },
    plan: s?.plan ?? null, clock: s?.clock ?? null, cast: (s?.cast ?? []).map((c) => ({ who: c.extra, e: c.e, n: c.n, heading: c.heading, hidden: c.hidden, drawn: c.drawn, posture: c.posture, carry: c.carry ?? null, carried: c.carried ?? null })) };
});
// Stand a few metres ahead of the nearest of the people passing, off their walk toward the
// roadway, and look back at them as they come (drawn, shown and walking; else the nearest shown).
const lookAtNearest = (r) => page.evaluate((r) => {
  const a = window.__chicago4d, v = a.walker.state;
  const seen = r.cast.filter((c) => !c.hidden && c.drawn).map((c) => ({ ...c, d: Math.hypot(c.e - v.e, c.n - v.n) })).sort((x, y) => x.d - y.d);
  const walking = seen.filter((x) => x.posture === 'stand' && !/rest|watch/.test(x.who) && x.d < 40);
  const c = walking.find((x) => /trunk|mattress|featherbed|runners/.test(x.who)) ?? walking[0] ?? seen[0];
  if (!c) return null;
  const h = (c.heading * Math.PI) / 180, l = h - Math.PI / 2;
  const e = c.e + Math.sin(h) * 9 + Math.sin(l) * 2.2, n = c.n + Math.cos(h) * 9 + Math.cos(l) * 2.2;
  const yaw = ((Math.atan2(c.e - e, c.n - n) * 180) / Math.PI + 360) % 360;
  a.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: -3 });
  return { who: c.who, d: Math.round(c.d), yaw: Math.round(yaw) };
}, r);
const shot = async (name) => { const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 86 }); console.log('  wrote', file); };
// Let the stage build and its people load and walk on (real seconds: the stage plays on the frame clock).
const play = async (rounds) => { for (let i = 0; i < rounds; i++) { await frames(4); await settle(250); } };
const hold = () => page.evaluate(() => { const b = document.querySelector('.fire-clock'); if (b?.dataset.running === 'yes') b.querySelector('.fire-clock-play').click(); });
async function view(name, want) {
  await play(24);
  let r = await scenes();
  // Bodies load a few a frame (slowly on a software renderer): wait for the scene to be drawn.
  for (let i = 0; i < 30 && r.plan?.kind !== 'none' && r.cast.filter((c) => c.drawn && !c.hidden).length < 3; i++) { await play(6); r = await scenes(); }
  console.log(`  ${name}:`, JSON.stringify({ time: r.time, at: r.at, plan: r.plan, clock: r.clock, shown: r.cast.filter((c) => !c.hidden).length, drawn: r.cast.filter((c) => c.drawn).length, cast: r.cast.length }));
  if (!want.includes(r.plan?.kind)) fail.push(`${name}: the street is ${r.plan?.kind} (${r.plan?.why}), not ${want.join(' or ')}`);
  if (r.plan?.kind !== 'none' && !r.cast.some((c) => c.drawn && !c.hidden)) fail.push(`${name}: nobody drawn`);
  const look = await lookAtNearest(r);
  console.log('    looking at', JSON.stringify(look));
  await play(3);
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
  await hold();
  await play(6);
  let r = await scenes();
  console.log('  at the barn, 8:57:', JSON.stringify({ time: r.time, plan: r.plan, cast: r.cast.length }));
  if (r.plan?.kind !== 'none' || r.cast.length) fail.push(`before the barn catches, people staged: ${JSON.stringify(r.plan)}`);
  // A quarter hour on: DeKoven Street with the fire coming.
  await page.click('.fire-clock-step[aria-label="On a quarter hour"]');
  const first = await view('1-dekoven-ahead', ['ahead']);
  // The loop: let it play on until someone has been round, and see them back at the head.
  const who = first.cast.find((c) => c.carry === 'trunk')?.who ?? first.cast.find((c) => !c.hidden)?.who;
  const loopFrom = first.clock;
  // QA_NOLOOP=1 (a slow desktop software renderer): the loop is shown on the phone run.
  for (let i = 0; i < (process.env.QA_NOLOOP ? 0 : 40); i++) {
    await play(10);
    r = await scenes();
    if (r.clock - loopFrom > 90) break;
  }
  const again = r.cast.find((c) => c.who === who);
  r = await scenes();
  console.log('  the loop:', JSON.stringify({ clock: r.clock, who, again }));
  if (!process.env.QA_NOLOOP && !(r.clock - loopFrom > 60)) fail.push(`the stage did not play on: ${loopFrom} to ${r.clock}`);
  await lookAtNearest(r); await play(4); await shot('1b-dekoven-loop');
  // The owner, 2026-11-28: at 9:27 in a yard by the barn, told he was in the fire with only a glow
  // in sight. A quarter hour on from 9:12: the line names the buildings alight, not "in the fire",
  // unless one is beside the visitor.
  await page.click('.fire-clock-step[aria-label="On a quarter hour"]');
  await play(8);
  const said = await page.evaluate(() => { const a = window.__chicago4d, v = a.walker.state;
    return { line: document.querySelector('.fire-clock-line')?.textContent, time: document.querySelector('.fire-clock-time')?.textContent,
      alight: Math.round(a.fire.alightNear?.(v.e, v.n) ?? -1) }; });
  console.log('  9:27 by the barn:', JSON.stringify(said));
  if (/in the fire/.test(said.line ?? '') && !(said.alight >= 0 && said.alight <= 12)) fail.push(`9:27: "in the fire" with nothing alight beside: ${JSON.stringify(said)}`);
  // The Court House at 1:30 (the moment), held.
  await page.selectOption('.fire-clock-moments', 'court-house');
  await hold();
  await view('2-court-house', ['ahead', 'fleeing']);
  // The fire's edge from there.
  await page.click('.fire-clock-go:nth-of-type(2)');
  await hold();
  await view('3-edge', ['ahead']);
  // Back at the Court House half an hour on: the street burning, people running from it.
  await page.selectOption('.fire-clock-moments', 'court-house');
  await hold();
  await page.click('.fire-clock-step[aria-label="On a quarter hour"]');
  await view('4-court-house-burning', ['fleeing', 'none']);
  // Folded (the owner, 2026-11-28: "make that great fire controller collapsible"): the clock and
  // Run / Hold on one line, the rest hidden; open again.
  await page.click('.fire-clock-fold');
  await play(2);
  const folded = await page.evaluate(() => { const b = document.querySelector('.fire-clock'), r = b.getBoundingClientRect();
    return { folded: b.dataset.folded, h: Math.round(r.height), body: getComputedStyle(b.querySelector('.fire-clock-body')).display, quick: getComputedStyle(b.querySelector('.fire-clock-quick')).display }; });
  console.log('  folded:', JSON.stringify(folded));
  if (folded.folded !== 'yes' || folded.body !== 'none' || folded.quick === 'none' || folded.h > 110) fail.push(`folding did not fold the bar: ${JSON.stringify(folded)}`);
  await shot('5-folded');
  await page.click('.fire-clock-fold');
  const opened = await page.evaluate(() => document.querySelector('.fire-clock').dataset.folded);
  if (opened !== 'no') fail.push(`the bar did not open again: ${opened}`);
  await page.click('.fire-clock-leave');
  await play(4);
  r = await scenes();
  if (r.cast.length) fail.push(`Leave left the scenes: ${r.cast.length}`);
} catch (e) { errors.push(String(e)); }
await browser.close(); server.close();
const bad = [...fail, ...errors];
fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify({ fail, errors }, null, 2));
console.log(bad.length ? `FAIL ${tag}\n  ${bad.slice(0, 6).join('\n  ')}` : `PASS ${tag}`);
process.exit(bad.length ? 1 : 0);
