#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-3830 (the owner, 2026-11-28: "I would think there were at least some firemen?"; "like the
// firemen could be on a loop / So you could stand and see them pass"). In the free-roam fire night:
// the O'Leary barn's scene (the Great Fire jaunt's first stop) with the "Little Giant" coming up
// Jefferson Street, standing at the DeKoven Street corner on the plug, its two lines run through the
// lot and their streams on the barn; then, after the Water Works has burned, an engine drafting from
// the river at a bridge. Readings of the stage (the engine dressed and working, the lines laid and
// held, a stream from each pipe) and page screenshots.
//   QA_OUT=/tmp/firemen node tools/qa_firemen_t3830.mjs        (QA_DESKTOP=1 for 1280x800)
//   QA_BEFORE=1: the same views, reading nothing of the firemen (the "before" pictures).
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'firemen-3830');
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP, before = !!process.env.QA_BEFORE;
const only = (process.env.QA_ONLY || 'barn,pass,river').split(',');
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
    cast: (x?.cast ?? []).filter((c) => /little_giant|neighbour_hose|fire_roam_(engine|hose|draft)/.test(c.extra ?? '')) });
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
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await page.click('#welcome-fire');
  await page.waitForSelector('.fire-clock', { timeout: 300000 });
  await hold(); await play(3);
  if (only.includes('barn')) {
    await page.selectOption('.fire-clock-moments', 'oleary-barn');
    await hold();
    // The engine coming round the corner.
    let r = await until((r) => r.stopId === 'oleary-barn' && r.stop.clock >= 6.5 && (before || r.stop.teams.some((t) => t.body === 'steamer' && t.taken)), 30);
    console.log('  barn, arriving:', JSON.stringify({ time: r.time, stop: r.stopId, clock: r.stop.clock, teams: r.stop.teams }));
    console.log('  barn, teams built:', JSON.stringify(await page.evaluate(() => ['hay_wagon_dekoven_1871', 'express_wagon_state_madison_1871'].map((id) => {
      const t = window.__chicago4d.townTransport, a = t?.actorById?.(id);
      return { id, state: t?.stageState?.(id) ?? null, mode: a?.mode ?? null, way: a?.way ?? null, problems: (window.__chicago4d.problems ?? []).filter((p) => String(p).includes(id) || /town transport/.test(String(p))).slice(0, 6) };
    }))));
    if (r.stopId !== 'oleary-barn') fail.push(`barn: the stop scene is ${r.stopId}`);
    if (!before && !r.stop.teams.some((t) => t.body === 'steamer' && t.dressed)) fail.push(`barn: no steamer dressed (${JSON.stringify(r.stop.teams)})`);
    await look(-352.0, -1963.0, -367.5, -1985.0, -4); await play(2);
    await shot('1-giant-arrives');
    // The lines out and the streams on.
    r = await until((r) => before ? r.stop.clock >= 40 : r.stop.clock >= 40 && r.stop.hoses.length && r.stop.hoses.every((h) => h.held), 160);
    const S = r.stop;
    console.log('  barn, at work:', JSON.stringify({ time: r.time, clock: S.clock, teams: S.teams, hoses: S.hoses, suction: S.suction, cast: S.cast.map((c) => [c.extra, c.e, c.n, c.hands ?? null, c.ride ?? null]) }));
    if (!before) {
      const st = S.teams.find((t) => t.body === 'steamer');
      if (!st?.working) fail.push('barn: the engine is not at work');
      if (S.hoses.length !== 2 || S.hoses.some((h) => !h.held || !h.stream || h.laid < h.of - 3)) fail.push(`barn: the two lines are not out and held (${JSON.stringify(S.hoses)})`);
      if (!S.suction.length) fail.push('barn: no suction to the plug');
    }
    await look(-348.5, -1962.5, -358.5, -1969.0, -6); await play(2);
    await shot('2-giant-at-work');
    await look(-307.0, -1952.0, -313.5, -1926.0, 2); await play(2);
    await shot('3-streams-on-barn');
    await look(-308.6, -1927.5, -318.5, -1925.0, 6); await play(2);
    await shot('3b-pipemen');
    await look(-311.0, -1962.0, -319.0, -1927.0, -2); await play(2);
    await shot('4-from-the-stand');
  }
  if (only.includes('pass')) {
    // An engine and its hose carriage passing on Franklin Street by Parmelee's stables, ahead of the
    // fire at half past eleven (the stop's own scene plays beside it; the street keeps its traffic).
    await page.selectOption('.fire-clock-moments', 'parmelee');
    await hold();
    const V = { e: 212.8, n: -950.4 };
    await look(V.e, V.n, V.e, V.n + 40, -3); await play(3);
    const near = (r) => r.street.teams.filter((t) => /steamer|hose_carriage/.test(t.body ?? '') && !t.hidden && Number.isFinite(t.e))
      .map((t) => ({ t, d: Math.hypot(t.e - V.e, t.n - V.n) })).sort((a, b) => a.d - b.d)[0] ?? null;
    let r = await until((r) => before ? (r.street.clock ?? 0) >= 16 : (near(r)?.d ?? 99) <= 30 && near(r).t.body === 'steamer', 60, 'waiting for an engine');
    await still(true); r = await read();
    if (!before && !near(r)) console.log('  pass: problems', JSON.stringify(await page.evaluate(() => (window.__chicago4d.problems ?? []).filter((p) => /town transport/.test(String(p))).slice(0, 8))));
    const n0 = near(r);
    console.log('  passing:', JSON.stringify({ time: r.time, plan: r.plan?.id ?? r.plan, clock: r.street.clock, near: n0, crew: r.street.cast.map((c) => [c.extra, c.e, c.n, c.ride ?? null, c.hidden]) }));
    if (!before && !n0) fail.push('pass: no engine came by');
    if (!before && !r.street.cast.some((c) => /fire_roam_engine_/.test(c.extra) && c.ride && !c.hidden)) fail.push('pass: the engine\'s crew is not aboard');
    // Held where it is: seen from the kerb a little ahead of it, half-front.
    const at = n0?.t ?? { e: V.e, n: V.n + 25, heading: 180 };
    const h = ((at.heading ?? 180) * Math.PI) / 180, f = [Math.sin(h), Math.cos(h)], rt = [Math.cos(h), -Math.sin(h)];
    await look(at.e + f[0] * 9 + rt[0] * 4.5, at.n + f[1] * 9 + rt[1] * 4.5, at.e - f[0] * 1.5, at.n - f[1] * 1.5, -3); await frames(3);
    await shot('5-engine-passes');
  }
  if (only.includes('river')) {
    // After the Water Works has burned: an engine drafting from the river at State Street bridge's south end.
    await page.selectOption('.fire-clock-moments', 'water-works');
    await hold();
    await look(834.0, -8.0, 836.0, 31.0, -4); await play(3);
    let r = await until((r) => before || (r.plan?.draft && r.street.hoses.some((h) => h.held) && r.street.teams.some((t) => t.working)), 60, 'waiting for the draft');
    console.log('  river:', JSON.stringify({ time: r.time, plan: r.plan, teams: r.street.teams.filter((t) => t.body), hoses: r.street.hoses, suction: r.street.suction,
      cast: r.street.cast.filter((c) => /draft/.test(c.extra)).map((c) => [c.extra, c.e, c.n, c.hands ?? null]) }));
    if (!before) {
      if (!r.plan?.draft) fail.push(`river: no engine drafting (${JSON.stringify(r.plan)})`);
      if (!r.street.suction.length) fail.push('river: no suction');
      if (!r.street.hoses.some((h) => h.held && h.tip)) fail.push('river: no line held');
    }
    // Framed on the engine where the page put it (the quay it found room on): from the street in
    // front of it, half-left, then from beside it over the suction into the river.
    const T = r.street.teams.find((t) => t.mover === 'draft' && Number.isFinite(t.e)) ?? { e: 840.5, n: 33.5, heading: 180 };
    const h = ((T.heading ?? 180) * Math.PI) / 180, f = [Math.sin(h), Math.cos(h)], rt = [Math.cos(h), -Math.sin(h)];
    const W = r.street.suction[0]?.to ?? { e: T.e - f[0] * 7, n: T.n - f[1] * 7 };
    await look(T.e + f[0] * 17 - rt[0] * 8, T.n + f[1] * 17 - rt[1] * 8, T.e, T.n, -4); await play(2);
    await shot('6-drafting-at-the-river');
    await look(T.e - rt[0] * 6 + f[0] * 2, T.n - rt[1] * 6 + f[1] * 2, (T.e + W.e) / 2, (T.n + W.n) / 2, -16); await play(2);
    await shot('7-suction-in-the-river');
  }
} catch (e) { errors.push(String(e)); }
await browser.close(); server.close();
const bad = [...fail, ...errors];
fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify({ fail, errors }, null, 2));
console.log(bad.length ? `FAIL ${tag}\n  ${bad.slice(0, 6).join('\n  ')}` : `PASS ${tag}`);
process.exit(bad.length ? 1 : 0);
