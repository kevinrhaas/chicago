#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-3816, the last part — the fire night's traffic in free roam (fire-scenes.js MOVERS): town
// teams and a rider passing in the roadway on a loop, driven as a visitor does it: Home's "The
// Great Fire", the clock a quarter hour on (DeKoven Street, the fire coming), then the Court
// House a quarter hour after its moment (the fire come to the street: a load alight, the one
// runaway on a desktop). At each, which movers the stage has taken, and a page screenshot from
// the walk looking back at a wagon and at the rider as they come; then a wagon seen back at
// the head of its way (the loop), hidden in between.
//   QA_DESKTOP=1 QA_OUT=/tmp/ftraffic node tools/qa_fire_traffic_t3816.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'fire-traffic-3816');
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
const read = () => page.evaluate(() => {
  const a = window.__chicago4d, s = a.fireRoam?.scenes;
  return { time: document.querySelector('.fire-clock-time')?.textContent ?? null, at: { e: Math.round(a.walker.state.e), n: Math.round(a.walker.state.n) },
    plan: s?.plan ?? null, clock: s?.clock ?? null, teams: s?.teams ?? [],
    riders: (s?.cast ?? []).filter((c) => c.mount).map((c) => ({ who: c.extra, e: c.e, n: c.n, heading: c.heading, hidden: c.hidden, drawn: c.drawn, mount: c.mount })) };
});
// Stand on the walk ahead of a mover (`pick` from the reading), and look back at it as it comes.
const lookAt = (m, ahead = 16) => page.evaluate(({ m, ahead }) => {
  const a = window.__chicago4d, h = (m.heading * Math.PI) / 180, r = h + Math.PI / 2;
  const e = m.e + Math.sin(h) * ahead + Math.sin(r) * 6.5, n = m.n + Math.cos(h) * ahead + Math.cos(r) * 6.5;
  const yaw = ((Math.atan2(m.e - e, m.n - n) * 180) / Math.PI + 360) % 360;
  a.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: -4 });
  return { e: Math.round(e), n: Math.round(n), yaw: Math.round(yaw) };
}, { m, ahead });
const shot = async (name) => { const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 86 }); console.log('  wrote', file); };
// Wait until the stage has `want` shown and taken (a mover of `kinds`), up to `rounds` polls.
async function waitFor(kinds, rounds = 60) {
  let r = await read();
  for (let i = 0; i < rounds; i++) {
    const t = r.teams.find((x) => x.taken && !x.hidden && x.e !== null && kinds.includes(x.mover ?? ''));
    const rd = kinds.includes('rider') ? r.riders.find((x) => !x.hidden && x.mount === 'up') : null;
    if (t || rd) return { r, t, rd };
    await play(4); r = await read();
  }
  return { r, t: null, rd: null };
}
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await page.click('#welcome-fire');
  await page.waitForSelector('.fire-clock', { timeout: 300000 });
  await hold();
  await page.click('.fire-clock-step[aria-label="On a quarter hour"]');
  await play(10);
  let r = await read();
  console.log('  DeKoven, ahead:', JSON.stringify({ time: r.time, plan: r.plan, teams: r.teams.map((t) => [t.team, t.taken, t.hidden]), riders: r.riders.length }));
  if (r.plan?.kind !== 'ahead') fail.push(`DeKoven: the street is ${r.plan?.kind}`);
  const want = desktop ? 4 : 2;
  if ((r.plan?.movers?.length ?? 0) + r.riders.length < (desktop ? 4 : 3)) fail.push(`DeKoven: too little traffic: ${JSON.stringify(r.plan?.movers)} + ${r.riders.length} riders`);
  // A wagon coming.
  let w = await waitFor(['express', 'dray', 'empty']);
  console.log('  a wagon:', JSON.stringify(w.t), 'seen', want);
  if (!w.t) fail.push('DeKoven: no wagon taken and shown');
  else { await lookAt(w.t, 24); await play(2); await shot('1-dekoven-wagon'); }
  // The rider.
  w = await waitFor(['rider'], 90);
  console.log('  the rider:', JSON.stringify(w.rd));
  if (!w.rd) fail.push(`DeKoven: no rider up (${JSON.stringify(w.r.riders)})`);
  else { await lookAt(w.rd, 26); await play(2); await shot('2-dekoven-rider'); }
  // The loop: a team hidden at the foot, and shown again at the head.
  {
    const seen = new Map();
    for (let i = 0; i < 60; i++) {
      r = await read();
      for (const t of r.teams) { const s = seen.get(t.team) ?? new Set(); s.add(t.hidden ? 'hidden' : 'shown'); seen.set(t.team, s); }
      if ([...seen.values()].some((s) => s.has('hidden') && s.has('shown'))) break;
      await play(4);
    }
    const looped = [...seen].filter(([, s]) => s.has('hidden') && s.has('shown')).map(([k]) => k);
    console.log('  looped:', JSON.stringify(looped), 'clock', r.clock);
    if (!looped.length) fail.push('no team was seen hidden and shown again');
  }
  // The Court House, a quarter hour after its moment: the fire at the street (QA_NOCOURT=1: a slow
  // desktop software renderer stops at DeKoven Street).
  if (!process.env.QA_NOCOURT) {
  await page.selectOption('.fire-clock-moments', 'court-house');
  await hold();
  await page.click('.fire-clock-step[aria-label="On a quarter hour"]');
  await play(10);
  r = await read();
  console.log('  Court House, burning:', JSON.stringify({ time: r.time, plan: r.plan, teams: r.teams.map((t) => [t.team, t.taken, t.hidden, t.burning ?? null, t.loose ?? null]), riders: r.riders.length }));
  if (r.plan?.kind === 'fleeing') {
    w = await waitFor(desktop ? ['burning'] : ['express'], 90);
    console.log('  by the fire:', JSON.stringify(w.t));
    if (w.t) { await lookAt(w.t, 24); await play(2); await shot('3-court-house-traffic'); }
    else fail.push('Court House: no wagon shown');
  }
  }
  // Leave: the teams back on their rounds, the stage empty.
  await page.click('.fire-clock-leave');
  await play(4);
  r = await read();
  if (r.teams.length) fail.push(`Leave left the traffic: ${r.teams.length}`);
} catch (e) { errors.push(String(e)); }
await browser.close(); server.close();
const bad = [...fail, ...errors];
fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify({ fail, errors }, null, 2));
console.log(bad.length ? `FAIL ${tag}\n  ${bad.slice(0, 6).join('\n  ')}` : `PASS ${tag}`);
process.exit(bad.length ? 1 : 0);
