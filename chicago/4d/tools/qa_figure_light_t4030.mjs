#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4030 — the night light on the people, horses and driven vehicles (figure-light.js), drawn at
// night from given views, with its cost: the frame timed with the light on and held off (the same
// view, alternated), the map's bake times and bytes. Boots the source tree.
//   QA_YEAR=1835 QA_TIME=21:30 QA_VIEWS="107,-103,180,0" QA_DESKTOP=1 QA_OUT=/tmp/fl node tools/qa_figure_light_t4030.mjs
// QA_FIRE=1871-10-09T01:30 sets the fire time (1871). QA_TIER=light|balanced sets the scene detail.
// QA_BEFORE=1 serves origin/dev's copy of every file this branch changed (QA_BASE, default
// origin/dev), so a view is drawn as it was before. QA_TIMING=n frames each way (default 24).
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'figure-light-4030');
fs.mkdirSync(out, { recursive: true });
const YEAR = process.env.QA_YEAR || '1835', TIME = process.env.QA_TIME || '21:30', FIRE = process.env.QA_FIRE || null;
const VIEWS = (process.env.QA_VIEWS || '107,-103,180,0').split(';').map((v) => v.split(',').map(Number));
const desktop = !!process.env.QA_DESKTOP, TIER = process.env.QA_TIER || null, BEFORE = !!process.env.QA_BEFORE;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream' };
// The files this branch changed, served as the base had them (QA_BEFORE).
const old = new Map();
if (BEFORE) {
  const base = process.env.QA_BASE || 'origin/dev';
  const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const rel = path.relative(top, root);
  for (const f of execFileSync('git', ['diff', '--name-only', base, '--', 'renderers/web/'], { encoding: 'utf8' }).split('\n').filter(Boolean)) {
    try { old.set('/' + path.relative(rel, f), execFileSync('git', ['show', `${base}:${f}`], { maxBuffer: 1 << 28 })); } catch { /* new on this branch */ }
  }
  console.log('before: serving', old.size, 'files from', base);
}
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (old.has(url)) { res.writeHead(200, { 'Content-Type': types[path.extname(url)] || 'application/octet-stream' }); res.end(old.get(url)); return; }
  let p = path.join(root, url);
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
page.on('console', (m) => { if (m.type() === 'error' && /shader|program|glsl|figure/i.test(m.text())) { errors.push(m.text().slice(0, 800)); console.log('CONSOLE', m.text().slice(0, 1500)); } });
const tag = `${YEAR}-${desktop ? 'desktop' : 'phone'}${TIER ? `-${TIER}` : ''}${BEFORE ? '-before' : '-after'}`;
const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
const report = { year: YEAR, time: TIME, fire: FIRE, tag, views: [] };
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=${YEAR}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.evaluate(async () => { const a = window.__chicago4d; for (let i = 0; i < 40 && a.welcome.state !== 'world'; i++) { a.welcome.enter('spawn'); await new Promise((r) => setTimeout(r, 500)); } });
  if (TIER) await page.evaluate((t) => window.__chicago4d.setDetail?.(t) ?? window.__chicago4d.detail?.set?.(t), TIER);
  if (FIRE) await page.evaluate((iso) => window.__chicago4d.fire.set(iso), FIRE);
  else await page.evaluate((t) => window.__chicago4d.timeOfDay.set(t, { transient: true }), TIME);
  if (process.env.QA_PROBE) await page.evaluate(() => { window.__qaProbe = true; });
  console.log('booted', await page.evaluate(() => ({ time: window.__chicago4d.timeOfDay.current.hhmm, fire: window.__chicago4d.fire?.time?.() ?? null })));
  for (const [k, v] of VIEWS.entries()) {
    await page.evaluate((v) => { const a = window.__chicago4d; a.setFly?.(false); a.walker.teleport({ local_e: v[0], local_n: v[1], yaw_deg: v[2], pitch_deg: v[3] ?? 0 }); }, v);
    for (let i = 0; i < (Number(process.env.QA_WAIT) || 30); i++) { await page.evaluate(() => { const a = window.__chicago4d; for (let j = 0; j < 4; j++) a.step(); }); await settle(500); }
    // QA_AUTO: stand QA_AUTO metres from the built figure the night light reaches most, on the
    // side its light comes from, looking at them (the view is recorded with the reading).
    if (process.env.QA_AUTO) {
      const auto = await page.evaluate((m) => {
        const a = window.__chicago4d, f = a.figureLight;
        let best = null;
        const at = [];
        for (const x of a.humans?.actors ?? []) if (x.body) { const p = x.root.getWorldPosition(x.root.position.clone()); at.push({ x: p.x, z: p.z }); }
        // The crowd's people too (middle and far), nearest first: the one stood to will be built.
        for (const p of a.crowd?.sample?.(200) ?? []) at.push({ x: p.e, z: -p.n });
        for (const p of at) {
          const l = f?.lightAt(p.x, p.z);
          const e = l ? 0.2126 * l.rgb[0] + 0.7152 * l.rgb[1] + 0.0722 * l.rgb[2] : 0;
          if (!best || e > best.e) best = { e, p, slope: l?.slope ?? [0, 1] };
        }
        if (!best) return null;
        const s = Math.hypot(...best.slope) || 1, dx = best.slope[0] / s, dz = best.slope[1] / s;
        // Along the street (across the light's slope) and a little back from the light (a lit
        // house's light slopes up to its wall), so the figure's lit side is seen from the street;
        // the side of the two that is open ground where the router can say.
        let cx = 0, cz = 0;
        for (const side of [1, -1]) {
          cx = best.p.x - dz * side * m - dx * 3; cz = best.p.z + dx * side * m - dz * 3;
          if (!(a.router?.built && a.router.blockedAt?.(cx, -cz))) break;
        }
        const e = cx, n = -cz, te = best.p.x, tn = -best.p.z;
        const yaw = (Math.atan2(te - e, tn - n) * 180 / Math.PI + 360) % 360;
        a.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: -6 });
        return { view: [+e.toFixed(1), +n.toFixed(1), +yaw.toFixed(1), -6], light: +best.e.toFixed(3) };
      }, Number(process.env.QA_AUTO) || 6);
      console.log('  auto view', JSON.stringify(auto));
      if (auto) { v.splice(0, 4, ...auto.view); for (let i = 0; i < 6; i++) await page.evaluate(() => { const a = window.__chicago4d; for (let j = 0; j < 2; j++) a.step(); }); }
    }
    // The same frame with the light and without: nothing moves between them (setAnimationHold).
    await page.evaluate(() => { const a = window.__chicago4d; a.setAnimationHold?.(true); a.step(); a.step(); });
    const row = await page.evaluate((n) => {
      const a = window.__chicago4d, gl = a.renderer.getContext(), px = new Uint8Array(4);
      const frame = () => { a.step(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
      const time = (on) => { if (a.figureLight) a.figureLight.enabled = on; frame(); frame(); const t0 = performance.now(); for (let i = 0; i < n; i++) frame(); return (performance.now() - t0) / n; };
      const r = { draws: 0 };
      if (n > 0 && a.figureLight) {
        const ons = [], offs = [];
        for (let round = 0; round < 2; round++) { ons.push(time(true)); offs.push(time(false)); }
        a.figureLight.enabled = true;
        r.frameOnMs = +(ons.reduce((x, y) => x + y) / ons.length).toFixed(2); r.frameOffMs = +(offs.reduce((x, y) => x + y) / offs.length).toFixed(2);
      }
      a.renderer.info.reset?.(); a.figureLight && (a.figureLight.enabled = false); a.step(); const offDraws = a.renderer.info.render.calls;
      a.figureLight && (a.figureLight.enabled = true); a.step(); a.step(); r.draws = a.renderer.info.render.calls; r.drawsOff = offDraws;
      r.figure = a.figureLight?.stats ?? null;
      const c = a.crowd?.census?.() ?? {}; r.crowd = { mid: c.mid, far: c.far };
      const built = (a.humans?.actors ?? []).filter((x) => x.body);
      r.humans = built.length;
      // QA_PROBE: where the built figures stand (local e, n), to choose a view by.
      if (window.__qaProbe) r.at = built.slice(0, 30).map((x) => { const p = x.root?.position ?? x.position; return [Math.round(p.x), Math.round(-p.z)]; });
      return r;
    }, BEFORE ? 0 : Number(process.env.QA_TIMING) || 24);
    console.log(`  view ${k} ${v.join(',')}: ${JSON.stringify(row)}`);
    report.views.push({ view: v, ...row });
    const url = await page.evaluate(() => { const a = window.__chicago4d; for (let i = 0; i < 3; i++) a.step(); return a.renderer.domElement.toDataURL('image/jpeg', 0.82); });
    const file = path.join(out, `${tag}-view${k}.jpg`);
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log('  wrote', file);
    if (process.env.QA_OFFSHOT && !BEFORE) {
      const off = await page.evaluate(() => { const a = window.__chicago4d; a.figureLight.enabled = false; for (let i = 0; i < 3; i++) a.step(); const u = a.renderer.domElement.toDataURL('image/jpeg', 0.82); a.figureLight.enabled = true; return u; });
      fs.writeFileSync(path.join(out, `${tag}-view${k}-lightoff.jpg`), Buffer.from(off.split(',')[1], 'base64'));
    }
    await page.evaluate(() => window.__chicago4d.setAnimationHold?.(false));
  }
} catch (e) { errors.push(String(e?.stack || e)); }
report.errors = errors;
fs.writeFileSync(path.join(out, `${tag}.json`), JSON.stringify(report, null, 1));
console.log(errors.length ? `ERRORS ${errors.length}\n${errors.slice(0, 5).join('\n')}` : 'no page errors');
await browser.close(); server.close();
process.exit(errors.length ? 1 : 0);
