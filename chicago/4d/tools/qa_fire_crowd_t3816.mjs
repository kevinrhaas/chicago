#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-3816 — the fire night's crowd (renderers/web/js/fire-crowd.js through crowd.js), drawn at a
// fire time from given views, with the crowd layer's count and its own cost a frame timed in the
// page (update(1/60) x120, as T-3555's row was). Boots the source tree (or SMOKE_ROOT's site).
//   QA_FIRE=1871-10-09T01:30 QA_VIEWS="580,-408,317,0;583,-310,10,-2" QA_DESKTOP=1 QA_OUT=/tmp/fc node tools/qa_fire_crowd_t3816.mjs
// QA_TIER=light sets the scene detail first; QA_OFF=1 draws the same views with the crowd hidden;
// QA_BOTH=1 writes each view without the crowd (-before) and with it. One view a run is kinder to
// software GL (a view at a busy stop takes ten minutes or more). Diagnostics: QA_ISOLATE=1 (the
// crowd alone on white, and close-ups of its first middle-tier people), QA_DIAG, QA_DEBUG (flat
// red), QA_TRACE (bodies loading), QA_PROFILE (the update's own JS profile), QA_HANG=s (stack of
// a page that stops answering). QA_STEPS / QA_SETTLE: frames and ms a wait round (4, 500).
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'fire-crowd-3816');
fs.mkdirSync(out, { recursive: true });
const FIRE = process.env.QA_FIRE || '1871-10-09T01:30';
const VIEWS = (process.env.QA_VIEWS || '580,-408,317,0').split(';').map((v) => v.split(',').map(Number));
const desktop = !!process.env.QA_DESKTOP, TIER = process.env.QA_TIER || null, OFF = !!process.env.QA_OFF;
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
const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && /shader|program|glsl/i.test(m.text())) console.log('CONSOLE', m.text().slice(0, 1500)); }); page.on('crash', () => console.log('PAGE CRASH', Math.round(process.memoryUsage().rss/1e6)));
const tag = `${desktop ? 'desktop' : 'phone'}${TIER ? `-${TIER}` : ''}${OFF ? '-off' : ''}`;
const report = { fire: FIRE, tag, views: [] };
// QA_HANG=s: a page that stops answering for s seconds is paused and its stack printed.
if (process.env.QA_HANG) {
  const cdp = await context.newCDPSession(page); await cdp.send('Debugger.enable');
  cdp.on('Debugger.paused', (ev) => { console.log('HUNG AT', ev.callFrames.slice(0, 12).map((f) => `${f.functionName}@${f.url.split('/').pop()}:${f.location.lineNumber + 1}`).join(' < ')); cdp.send('Debugger.resume').catch(() => {}); });
  let beat = Date.now(); setInterval(() => { if (Date.now() - beat > Number(process.env.QA_HANG) * 1000) { beat = Date.now(); cdp.send('Debugger.pause').catch(() => {}); } }, 2000).unref();
  page.on('console', () => { beat = Date.now(); });
  globalThis.__beat = () => { beat = Date.now(); };
}
const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.evaluate(async () => { const a = window.__chicago4d; for (let i = 0; i < 40 && a.welcome.state !== 'world'; i++) { a.welcome.enter('spawn'); await new Promise((r) => setTimeout(r, 500)); } });
  if (TIER) await page.evaluate((t) => window.__chicago4d.setDetail?.(t) ?? window.__chicago4d.detail?.set?.(t), TIER);
  await page.evaluate((iso) => window.__chicago4d.fire.set(iso), FIRE);
  console.log('booted; fire', await page.evaluate(() => window.__chicago4d.fire.time()));
  for (const [k, v] of VIEWS.entries()) {
    await page.evaluate((v) => { const a = window.__chicago4d; a.setFly?.(false); a.walker.teleport({ local_e: v[0], local_n: v[1], yaw_deg: v[2], pitch_deg: v[3] ?? 0 }); }, v);
    // The crowd reads, loads its bodies and bakes its cards over some frames: run them.
    for (let i = 0; i < (Number(process.env.QA_WAIT) || 40); i++) { await page.evaluate((n) => { const a = window.__chicago4d; for (let j = 0; j < n; j++) a.step(); }, Number(process.env.QA_STEPS) || 4); globalThis.__beat?.(); await settle(Number(process.env.QA_SETTLE) || 500);
      if (process.env.QA_TRACE && i % 4 === 3) console.log('   t', i, JSON.stringify(await page.evaluate(() => { const c = window.__chicago4d.crowd.census(); return { st: c.bodyStates, buildMs: Math.round(c.buildMs ?? 0), measureMs: Math.round(c.measureMs ?? 0), mid: c.mid, far: c.far, problems: c.problemsLast }; }))); }
    if (OFF) await page.evaluate(() => window.__chicago4d.crowd?.setShown(false));
    // QA_DEBUG=1: the middle bodies and loads drawn flat red (no animation texture), to see where they are.
    if (process.env.QA_DEBUG) await page.evaluate(() => {
      const g = window.__chicago4d.crowd.group;
      for (const m of g.children) if (/crowd_mid|crowd_load/.test(m.name)) { const T = Object.getPrototypeOf(m.material).constructor; m.material = new T({ color: 0xff2020, emissive: 0xff2020 }); }
    });
    let prof = null;
    if (process.env.QA_PROFILE) { prof = await context.newCDPSession(page); await prof.send('Profiler.enable'); await prof.send('Profiler.setSamplingInterval', { interval: 100 }); await prof.send('Profiler.start'); }
    const row = await page.evaluate(() => {
      const a = window.__chicago4d, c = a.crowd;
      let perFrame = null;
      if (c && a.camera) { const t0 = performance.now(); for (let i = 0; i < 120; i++) c.update(1 / 60, a.camera, a.walker.state); perFrame = +((performance.now() - t0) / 120).toFixed(3); }
      const cc = c?.census?.() ?? {};
      a.renderer.info.reset?.(); a.step();
      const on = a.renderer.info.render.calls, tris = a.renderer.info.render.triangles;
      return { mid: cc.mid, far: cc.far, paths: cc.paths, loads: cc.loads, bodies: cc.bodiesReady, mb: +((cc.bytes ?? 0) / 1048576).toFixed(2), tier: cc.tier,
        readMs: +(cc.readMs ?? 0).toFixed(1), groundMs: +(cc.groundMs ?? 0).toFixed(3), perFrame, fire: a.fireCrowd?.stats ?? null, draws: on, triangles: tris,
        sample: c?.sample?.(3), heap_mb: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) };
    });
    if (process.env.QA_DIAG) console.log('  diag', JSON.stringify(await page.evaluate(() => {
      const a = window.__chicago4d, g = a.crowd.group; let root = g; const chain = [];
      while (root.parent) { chain.push(root.parent.type + ':' + (root.parent.name || '')); root = root.parent; }
      const cam = a.camera, V = cam.position.constructor;
      const meshes = g.children.map((m) => {
        const r = { name: m.name, vis: m.visible, count: m.count, layers: m.layers?.mask };
        if (m.isInstancedMesh && m.count > 0) { const M = new m.matrixWorld.constructor(); const pts = [];
          for (let i = 0; i < Math.min(3, m.count); i++) { m.getMatrixAt(i, M); const v = new V().setFromMatrixPosition(M).applyMatrix4(m.matrixWorld); const w = v.clone().project(cam);
            pts.push([+v.x.toFixed(1), +v.y.toFixed(1), +v.z.toFixed(1), +w.x.toFixed(2), +w.y.toFixed(2), +w.z.toFixed(3)]); } r.pts = pts; }
        return r; });
      return { gvis: g.visible, chain, cam: [cam.position.x, cam.position.y, cam.position.z].map((x) => +x.toFixed(1)), camLayers: cam.layers.mask, meshes };
    })));
    if (prof) {
      const { profile } = await prof.send('Profiler.stop');
      const self = new Map(), dt = profile.timeDeltas, byId = new Map(profile.nodes.map((n) => [n.id, n]));
      const hits = new Map(); profile.samples.forEach((id, i) => hits.set(id, (hits.get(id) ?? 0) + (dt[i] ?? 0)));
      for (const [id, us] of hits) { const f = byId.get(id).callFrame; const key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`; self.set(key, (self.get(key) ?? 0) + us); }
      const tot = [...self.values()].reduce((a, b) => a + b, 0);
      console.log('  profile (self ms of', Math.round(tot / 1000), ')', [...self].sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k2, us]) => `\n    ${(us / 1000).toFixed(1)} ${k2}`).join(''));
    }
    console.log(`  view ${k} ${v.join(',')}: ${JSON.stringify(row)}`);
    report.views.push({ view: v, ...row });
    // QA_BOTH=1: the same view first with the crowd hidden (the city before this layer), then with it.
    if (process.env.QA_BOTH) {
      const off = await page.evaluate(() => { const a = window.__chicago4d; a.crowd.setShown(false); for (let i = 0; i < 2; i++) a.step(); const u = a.renderer.domElement.toDataURL('image/jpeg', 0.88); a.crowd.setShown(true); return u; });
      fs.writeFileSync(path.join(out, `${tag}-view${k}-before.jpg`), Buffer.from(off.split(',')[1], 'base64'));
    }
    const url = await page.evaluate(() => { const a = window.__chicago4d; for (let i = 0; i < 3; i++) a.step(); return a.renderer.domElement.toDataURL('image/jpeg', 0.88); });
    const file = path.join(out, `${tag}-view${k}.jpg`);
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log('  wrote', file);
    if (OFF) await page.evaluate(() => window.__chicago4d.crowd?.setShown(true));
    // QA_ISOLATE=1: the same view with only the crowd (and the lights) drawn, on a white sky.
    if (process.env.QA_ISOLATE) {
      const iso = await page.evaluate(() => {
        const a = window.__chicago4d, g = a.crowd.group; let sc = g; while (sc.parent) sc = sc.parent;
        const was = sc.children.map((c) => [c, c.visible]); const bg = sc.background, fog = sc.fog;
        for (const c of sc.children) if (c !== g && !c.isLight) c.visible = false;
        sc.background = null; sc.fog = null;
        a.renderer.setClearColor(0xffffff, 1);
        // Close up on the middle tier's first few people: a camera 6 m off each, at eye height.
        const cam = a.camera.clone(), V = g.position.constructor, M = a.camera.matrixWorld.constructor;
        const mids = g.children.filter((m) => /crowd_mid/.test(m.name) && m.count > 0);
        const cv = a.renderer.domElement, tiles = [];
        if (mids.length) {
          for (let k = 0; k < Math.min(4, mids.reduce((n, m) => n + m.count, 0)); k++) {
            const mesh = mids[k % mids.length], i = Math.floor(k / mids.length) % mesh.count, m = new M(); mesh.getMatrixAt(i, m);
            const p = new V().setFromMatrixPosition(m);
            cam.position.set(p.x + 4, p.y + 1.2, p.z + 4); cam.lookAt(p.x, p.y + 0.9, p.z); cam.updateMatrixWorld(true);
            a.renderer.render(sc, cam); tiles.push(cv.toDataURL('image/jpeg', 0.85));
          }
        }
        a.renderer.render(sc, a.camera);
        const url = a.renderer.domElement.toDataURL('image/jpeg', 0.9);
        window.__isoTiles = tiles;
        for (const [c, v] of was) c.visible = v; sc.background = bg; sc.fog = fog;
        return url;
      });
      fs.writeFileSync(path.join(out, `${tag}-view${k}-iso.jpg`), Buffer.from(iso.split(',')[1], 'base64'));
      const tiles = await page.evaluate(() => window.__isoTiles ?? []);
      tiles.forEach((t, j) => fs.writeFileSync(path.join(out, `${tag}-view${k}-close${j}.jpg`), Buffer.from(t.split(',')[1], 'base64')));
    }
  }
} catch (e) { errors.push(String(e)); }
report.errors = errors;
fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify(report, null, 2));
await browser.close(); server.close();
console.log(errors.length ? `FAIL\n  ${errors.slice(0, 3).join('\n  ')}` : `PASS ${tag}`);
process.exit(errors.length ? 1 : 0);
