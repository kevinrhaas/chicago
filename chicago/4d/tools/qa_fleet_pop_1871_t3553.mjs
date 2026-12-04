/**
 * qa_fleet_pop_1871_t3553.mjs — do the 1871 hulls' masts and rigging pop in as you walk up?
 * (T-3553; Kevin, 2026-12-04: "the ships masts and ropes when walking up they pop on screen").
 *
 *   bash tools/publish.sh && node tools/qa_fleet_pop_1871_t3553.mjs      (run from chicago/4d)
 *   QA_VIEWPORT=desktop|mobile|balanced   one run only
 *   QA_TAG=before|after                   before serves fleet.js / fleet-model.js from QA_BEFORE_REF
 *   QA_BEFORE_REF=<git ref>               (default origin/dev); after serves the working tree's
 *   QA_OUT=<dir>                          where frames and the readings go
 *
 * Serves ../../site/4d, boots /1871/ at a detail, holds a summer afternoon and walks the eye up
 * to a moored hull in small steps, rendering each. At each step it renders the hulls alone and
 * measures how much of that picture changed from the step before: the walk's own motion is a
 * small steady change, a pop a spike. Writes the readings and a few frames at named distances.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const root = process.cwd();
const require = createRequire(path.join(root, 'tools/qa.mjs'));
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const site = process.env.QA_SITE ? path.resolve(process.env.QA_SITE) : path.resolve(root, '../../site/4d');
const tag = process.env.QA_TAG || 'after';
const ref = process.env.QA_BEFORE_REF || 'origin/dev';
const out = process.env.QA_OUT || '/tmp/fleet-pop-1871-3553';
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  let p = path.join(site, decodeURIComponent(req.url.split('?')[0]));
  try {
    if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

// The hull walked up to (a bark moored on the north quay of the main river west of Clark), the line
// walked along (unit E, N from her: up the middle of the river from the west), the eye over the water.
const TARGET = { e: 780, n: 93, from: [-0.9969, -0.0784], eye: 3.0, aim: 9 };
const RUNS = [
  // [label, viewport, detail, far m, near m, step m, frames at]
  ['desktop', { width: 1280, height: 800 }, 'full', 420, 40, 3, [360, 330, 315, 200, 90]],
  ['balanced', { width: 1280, height: 800 }, 'balanced', 330, 40, 3, [280, 250, 235, 150, 70]],
  ['mobile', { width: 390, height: 780 }, 'light', 230, 24, 2, [180, 160, 146, 90, 45]],
];

const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const results = [];
try {
  for (const [label, viewport, detail, far, nearM, step, shots] of RUNS) {
    if (process.env.QA_VIEWPORT && process.env.QA_VIEWPORT !== label) continue;
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: label === 'mobile', hasTouch: label === 'mobile', serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(600000);
    // The fleet takes its detail when the layer is made, at boot: choose it before the page loads.
    await page.addInitScript((d) => { try { localStorage.setItem('chicago4d.settings', JSON.stringify({ detail: d })); } catch {} }, detail);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e)));
    for (const f of ['fleet.js', 'fleet-model.js']) {
      const body = tag === 'before'
        ? execFileSync('git', ['show', `${ref}:chicago/4d/renderers/web/js/${f}`], { maxBuffer: 1 << 26 })
        : fs.readFileSync(path.join(root, 'renderers/web/js', f));
      await page.route(`**/js/${f}`, (r) => r.fulfill({ body, contentType: 'text/javascript' }));
    }
    await page.goto(`http://127.0.0.1:${server.address().port}/1871/`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
    await page.waitForFunction(() => window.__chicago4d?.welcome.state === 'welcome', null, { timeout: 900000, polling: 1000 });
    await page.evaluate(async ({ d }) => {
      const a = __chicago4d;
      if (!a.welcome.enter('spawn')) throw Error('welcome entry failed');
      document.exitPointerLock?.();
      document.getElementById('control-help-gotit')?.click();
      a.renderer.setAnimationLoop(null);
      const st = document.createElement('style');
      st.textContent = '#look-tag { display: none !important; }';   // the look-around hint would sit on the hull
      document.head.append(st);
      await a.setDetail(d);
      a.world.setSun({ date: '1871-07-15', time: '16:00' });
      a.step();
    }, { d: detail });
    await page.waitForFunction(() => document.getElementById('gate').hidden).catch(() => {});
    const at = (dist, read) => page.evaluate(({ T, dist, read }) => {
      const a = __chicago4d;
      const e = T.e + T.from[0] * dist, n = T.n + T.from[1] * dist;
      a.setFly(true);
      a.walker.teleport({ local_e: e, local_n: n, altitude_m: T.eye,
        yaw_deg: Math.atan2(T.e - e, T.n - n) * 180 / Math.PI, pitch_deg: Math.atan2(T.aim - T.eye, dist) * 180 / Math.PI });
      a.step(0.05);
      a.navigator?.dock?.();
      a.camera.position.set(e, T.eye, -n);
      a.camera.lookAt(T.e, T.aim, -T.n);
      a.camera.updateMatrixWorld();
      a.world.follow(a.camera.position);
      a.world.aim(a.camera);
      // The fleet stepped from this very eye (the walk's own step may place the camera a hair off).
      a.vessels?.update?.(0, a.camera);
      const census = { ...(a.vessels?.fleet?.census ?? a.vessels?.census ?? {}) };
      let diff = null;
      if (read) {
        // The hulls alone (everything else hidden, on black): the walk moves them a little each
        // step, a pop changes many of their pixels at once.
        const shown = a.scene3d.children.map((c) => c.visible);
        const bg = a.scene3d.background;
        const clearRgb = a.renderer.getClearColor(a.scene3d.fog.color.clone()), clearA = a.renderer.getClearAlpha();
        for (const c of a.scene3d.children) if (c !== a.vessels.group && !c.isLight) c.visible = false;
        a.scene3d.background = null;
        a.renderer.setClearColor(0x000000, 1);
        a.renderer.render(a.scene3d, a.camera);
        const gl = a.renderer.getContext();
        const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
        const px = new Uint8Array(W * H * 4);
        gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
        a.scene3d.children.forEach((c, i) => { c.visible = shown[i]; });
        a.scene3d.background = bg;
        a.renderer.setClearColor(clearRgb, clearA);
        const prev = window.__popPrev;
        if (prev && prev.length === px.length) {
          let sum = 0;
          for (let i = 0; i < px.length; i += 4) sum += Math.abs(px[i] - prev[i]) + Math.abs(px[i + 1] - prev[i + 1]) + Math.abs(px[i + 2] - prev[i + 2]);
          diff = sum / (W * H * 3);
        }
        window.__popPrev = px;
      }
      a.renderer.render(a.scene3d, a.camera);
      return { census, diff };
    }, { T: TARGET, dist, read });
    const walk = [];
    await page.evaluate(() => { window.__popPrev = null; });
    for (let d = far; d >= nearM; d -= step) {
      const r = await at(d, true);
      walk.push({ d, diff: r.diff, near: r.census.near, drawn: r.census.drawn, lines: r.census.lines ?? null });
      if (shots.some((s) => Math.abs(s - d) < step / 2)) {
        await page.screenshot({ path: path.join(out, `${tag}-${label}-${d}m.png`), timeout: 600000 });
      }
    }
    const diffs = walk.map((w) => w.diff).filter((x) => x != null);
    const sorted = [...diffs].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const max = sorted[sorted.length - 1];
    const worst = walk.filter((w) => w.diff != null).sort((a, b) => b.diff - a.diff).slice(0, 5).map((w) => ({ d: w.d, diff: +w.diff.toFixed(3), ratio: +(w.diff / median).toFixed(1) }));
    const summary = { label, detail, viewport, errors, median: +median.toFixed(3), max: +max.toFixed(3), spike: +(max / median).toFixed(1), worst };
    console.log(JSON.stringify(summary));
    results.push({ ...summary, walk });
    await context.close();
  }
} finally {
  fs.writeFileSync(path.join(out, `${tag}-walk${process.env.QA_VIEWPORT ? `-${process.env.QA_VIEWPORT}` : ''}.json`), JSON.stringify({ target: TARGET, results }, null, 1) + '\n');
  await browser.close();
  server.close();
}
