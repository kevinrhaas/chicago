#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-3830 (the owner, 2026-12-04: "Where is Forquer Street should it be added drawn on the 1871
// plan", then "Yes, here, then stage No. 5"). In the free-roam fire night at 9:35: Forquer Street on
// the 1871 plan, and the "Chicago" No. 5 coming up Jefferson from Taylor to its plug at the corner of
// Forquer, its line strung down Jefferson to Taylor and its stream on the houses there; then the
// engine broken down and its men carrying sidewalk boards to the firebox (Andreas II p. 712).
// Readings of the stage and page screenshots.
//   QA_OUT=/tmp/no5 node tools/qa_no5_t3830.mjs        (QA_DESKTOP=1 for 1280x800)
//   QA_BEFORE=1: the same views, reading nothing of No. 5 or the street (the "before" pictures).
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
const hold = () => page.evaluate(() => { const b = document.querySelector('.fire-clock'); if (b?.dataset.running === 'yes') b.querySelector('.fire-clock-play').click(); });
// The fire clock's bar folded for a picture (on a phone it covers the street), opened again after.
const fold = (on) => page.evaluate((on) => {
  const d = document.querySelector('.tn-dock');
  if (d && !d.hidden && (d.dataset.folded === 'yes') !== on) d.querySelector(on ? '.tn-fold' : '.tn-unfold')?.click();
}, on);
// The town held still while a slow software-rendered picture is taken (the engines would drive on).
const still = (on) => page.evaluate((on) => window.__chicago4d.setAnimationHold?.(on), on);
const shot = async (name) => {
  await fold(true); await still(true); await frames(2);
  const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
  await still(false); await fold(false); console.log('  wrote', file);
};
const read = () => page.evaluate(() => {
  const s = window.__chicago4d.fireRoam?.scenes, st = s?.stop ?? null;
  const pick = (x) => ({ clock: x?.clock ?? null, teams: x?.teams ?? [], hoses: x?.hoses ?? [], suction: x?.suction ?? [],
    cast: (x?.cast ?? []).filter((c) => /fire_no5_/.test(c.extra ?? '')) });
  return { time: document.querySelector('.fire-clock-time')?.textContent ?? null, plan: s?.plan ?? null, stopId: st?.id ?? null,
    stop: pick(st), street: pick(s) };
});
const look = (e, n, te, tn, pitch = -6) => page.evaluate(({ e, n, te, tn, pitch }) => {
  const yaw = ((Math.atan2(te - e, tn - n) * 180) / Math.PI + 360) % 360;
  window.__chicago4d.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: pitch });
}, { e, n, te, tn, pitch });
async function until(test, rounds = 80, say = null) {
  let r = await read();
  for (let i = 0; i < rounds && !test(r); i++) {
    await play(3); r = await read();
    if (say && i % 10 === 9) console.log(`  ... ${say} ${i + 1}:`, JSON.stringify({ time: r.time, plan: r.plan?.id ?? null, clock: r.street.clock,
      teams: r.street.teams.map((t) => [t.team, t.mover ?? null, t.taken, t.hidden, t.e, t.n, t.dressed ?? null]) }));
  }
  return r;
}
const ID = 'roam:chicago-no5';
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  // Straight into the fire night at 9:35 (Schimmels: "in fine position ... by 9:35"), as the welcome's
  // fire button opens it at nine.
  await page.evaluate(() => { const a = window.__chicago4d; a.welcome?.enter?.('spawn'); return a.fireRoam.open({ at: '1871-10-08T21:35', place: 'fire_oleary_barn', rate: 0 }); });
  await page.waitForSelector('.fire-clock', { timeout: 300000 }); await hold(); await play(3);
  console.log('  clock:', await page.evaluate(() => document.querySelector('.fire-clock-time')?.textContent ?? null));
  await look(-363.0, -1872.0, -370.6, -1806.0, -3); await play(4);
  console.log('  street:', JSON.stringify(await page.evaluate(() => (window.__chicago4d.contextCity?.streetRows?.() ?? []).filter((r) => /Forquer/.test(r.name ?? '')).length)));
  let r = await until((r) => before ? (r.time ?? '') !== '' : r.stopId === ID && r.stop.clock >= 9 && r.stop.teams.some((t) => t.body === 'steamer' && t.dressed), 40, 'waiting for No. 5');
  console.log('  arriving:', JSON.stringify({ time: r.time, stop: r.stopId, clock: r.stop.clock, teams: r.stop.teams }));
  if (!before && r.stopId !== ID) fail.push(`no5: the stop scene is ${r.stopId}`);
  await look(-371.5, -1846.0, -370.6, -1806.0, -2); await play(1);
  await shot('1-no5-up-jefferson');
  r = await until((r) => before ? true : r.stop.clock >= 50 && r.stop.hoses?.length && r.stop.hoses.every((h) => h.held), 120, 'waiting for the stream');
  let S = r.stop;
  console.log('  at work:', JSON.stringify({ time: r.time, clock: S.clock, teams: S.teams, hoses: S.hoses, suction: S.suction, cast: S.cast.map((c) => [c.extra, c.e, c.n, c.hands ?? null, c.ride ?? null, c.carry ?? null]) }));
  if (!before) {
    const st = S.teams.find((t) => t.body === 'steamer');
    if (!st?.working) fail.push('no5: the engine is not at work');
    if (S.hoses?.length !== 1 || !S.hoses[0].held || !S.hoses[0].stream) fail.push(`no5: the line is not out and held (${JSON.stringify(S.hoses)})`);
    if (!S.suction?.length) fail.push('no5: no suction to the plug');
  }
  await look(-352.0, -1793.0, -370.0, -1806.0, -6); await play(1);
  await shot('2-at-the-plug-on-forquer');
  await look(-330.0, -1880.0, -346.0, -1893.0, -2); await play(1);
  await shot('3-stream-on-taylor');
  await look(-345.0, -1795.0, -460.0, -1801.0, -3); await play(1);
  await shot('4-down-forquer-street');
  r = await until((r) => before ? true : r.stop.clock >= 92 && r.stop.cast.some((c) => c.carry === 'boards' && c.carried), 120, 'waiting for the boards');
  S = r.stop;
  console.log('  broken down:', JSON.stringify({ time: r.time, clock: S.clock, teams: S.teams, cast: S.cast.map((c) => [c.extra, c.e, c.n, c.carry ?? null, c.carried ?? null]) }));
  if (!before) {
    if (S.teams.find((t) => t.body === 'steamer')?.working) fail.push('no5: the engine is still working while they fetch fuel');
    if (!S.cast.some((c) => c.carry === 'boards')) fail.push('no5: nobody carries sidewalk boards');
  }
  await look(-377.0, -1830.0, -374.0, -1810.0, -6); await play(1);
  await shot('5-boards-for-the-firebox');
  if (!before) {
    r = await until((r) => r.stop.clock >= 126, 80);
    if (!r.stop.teams.find((t) => t.body === 'steamer')?.working) fail.push('no5: the engine did not go again');
  }
} catch (e) { errors.push(String(e)); }
await browser.close(); server.close();
const bad = [...fail, ...errors];
fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify({ fail, errors }, null, 2));
console.log(bad.length ? `FAIL ${tag}\n  ${bad.slice(0, 6).join('\n  ')}` : `PASS ${tag}`);
process.exit(bad.length ? 1 : 0);
