#!/usr/bin/env node
// T-4032 — the Moon and the stars, photographed. Boots a published year, stands at the
// spawn, sets a night hour and looks toward the Moon (and up), writing JPEGs and a JSON
// of what took effect (the Moon's place and phase, its share of the night, the key).
//   node tools/qa_moon_stars_t4032.mjs                       # phone 390x780, 1835
//   QA_DESKTOP=1 QA_YEAR=1835 QA_TIME=22:00 node tools/qa_moon_stars_t4032.mjs
//   QA_BEFORE=origin/dev ...   serve the changed renderer files as they are on that ref
//                              (the frame before this change)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const root = process.cwd();
const require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const E = await import(path.join(root, 'renderers/web/js/sky-ephemeris.js'));
const site = path.resolve(root, process.env.SMOKE_ROOT || '../../site/4d');
const out = process.env.QA_OUT || '/tmp/qa-moon-stars-4032';
fs.mkdirSync(out, { recursive: true });
const YEAR = process.env.QA_YEAR || '1835';
const TIME = process.env.QA_TIME || '22:00';
const desktop = !!process.env.QA_DESKTOP;
const BEFORE = process.env.QA_BEFORE || '';
const BOOT_MS = Number(process.env.QA_BOOT_MS) || 300000;
const scene = JSON.parse(fs.readFileSync(path.join(root, `data/scenes/${YEAR}.json`), 'utf8'));
const datum = JSON.parse(fs.readFileSync(path.join(root, 'data/datum.json'), 'utf8'));
const moon = E.moonPosition({ lat: datum.origin_lat, lon: datum.origin_lon, date: scene.target_date, localMeanTime: TIME });
const VIEWS = JSON.parse(process.env.QA_VIEWS || JSON.stringify([
  ['moon', moon.elevationDeg > 2 ? moon.azimuthDeg : 200, moon.elevationDeg > 2 ? Math.min(25, Math.max(6, moon.elevationDeg - 4)) : 10],
  ['up', 180, 38],
]));
const changed = ['js/world.js', 'js/time-of-day.js', 'js/main.js'];
const beforeFiles = {};
if (BEFORE) {
  for (const f of changed) {
    beforeFiles[f] = execFileSync('git', ['show', `${BEFORE}:chicago/4d/renderers/web/${f}`], { cwd: root, maxBuffer: 64 << 20 });
  }
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const hit = BEFORE && changed.find((f) => url.endsWith(`/${f}`));
  if (hit) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(beforeFiles[hit]); return; }
  let p = path.join(site, url);
  try {
    if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const viewport = desktop ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: !desktop, hasTouch: !desktop });
const page = await context.newPage();
page.setDefaultTimeout(BOOT_MS);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const tag = `${desktop ? 'desktop' : 'phone'}-${YEAR}-${TIME.replace(':', '')}-${BEFORE ? 'before' : 'after'}`;
const rows = [];
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/${YEAR}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: BOOT_MS, polling: 500 });
  await page.waitForFunction(() => window.__chicago4d?.welcome.state === 'welcome', null, { timeout: BOOT_MS, polling: 1000 });
  await page.evaluate(() => {
    const a = __chicago4d; if (!a.welcome.enter('spawn')) throw Error('welcome entry failed');
    document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click();
  });
  await page.waitForFunction(() => document.getElementById('gate').hidden);
  // Let the town settle with its own loop (people placed, the first cloud picture), then hold.
  await page.waitForTimeout(8000);
  await page.evaluate((t) => { const a = __chicago4d; a.timeOfDay.set(t, { transient: true }); a.renderer.setAnimationLoop(null); }, TIME);
  for (const [name, az, el] of VIEWS) {
    const r = await page.evaluate(({ az, el }) => {
      const a = __chicago4d; const cam = a.camera;
      for (let i = 0; i < 3; i++) a.step();
      const d = { x: Math.sin(az * Math.PI / 180) * Math.cos(el * Math.PI / 180), y: Math.sin(el * Math.PI / 180), z: -Math.cos(az * Math.PI / 180) * Math.cos(el * Math.PI / 180) };
      cam.lookAt(cam.position.x + d.x, cam.position.y + d.y, cam.position.z + d.z); cam.updateMatrixWorld();
      a.world.aim(cam); a.world.updateClouds(cam, 0);
      a.renderer.render(a.scene3d, cam);
      const gl = a.renderer.getContext(); const w = gl.drawingBufferWidth; const h = gl.drawingBufferHeight; const px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let sum = 0; for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      const m = a.world.moon?.moon;
      return {
        mean: Math.round(sum / (w * h) * 10) / 10,
        key: a.world.light.intensity, exposure: a.renderer.toneMappingExposure, sun: a.world.describe(),
        moon: m ? { az: +m.azimuthDeg.toFixed(1), el: +m.elevationDeg.toFixed(1), lit: +m.illuminated.toFixed(3) } : null,
        share: a.world.moon?.share ?? null, night: a.world.nightSky?.state ? { stars: a.world.nightSky.state.starsShown, lim: a.world.nightSky.state.limitingMag, moonVisible: a.world.nightSky.state.moonVisible } : null,
        calls: a.renderer.info.render.calls,
      };
    }, { az, el });
    const file = `${tag}-${name}.jpg`;
    await page.screenshot({ path: path.join(out, file), type: 'jpeg', quality: 82, timeout: 240000 });
    rows.push({ view: name, az, el, file, ...r });
    console.log(name, JSON.stringify(r));
  }
  // The cost: the same held frame drawn with the Moon and stars on and off, finished each
  // time, interleaved so the machine's drift falls on both (SwiftShader: an upper bound).
  const cost = await page.evaluate(() => {
    const a = __chicago4d; const ns = a.world.nightSky; if (!ns) return null;
    const gl = a.renderer.getContext(); const on = { s: ns.stars.visible, m: ns.moon.visible };
    const t = { on: [], off: [] };
    const draw = (k) => { const t0 = performance.now(); a.renderer.render(a.scene3d, a.camera); gl.finish(); t[k].push(performance.now() - t0); };
    for (let i = 0; i < 6; i++) {
      ns.stars.visible = on.s; ns.moon.visible = on.m; draw('on');
      ns.stars.visible = false; ns.moon.visible = false; draw('off');
    }
    ns.stars.visible = on.s; ns.moon.visible = on.m;
    const med = (v) => v.sort((x, y) => x - y)[v.length >> 1];
    a.renderer.render(a.scene3d, a.camera);
    const callsOn = a.renderer.info.render.calls;
    ns.stars.visible = false; ns.moon.visible = false; a.renderer.render(a.scene3d, a.camera);
    const callsOff = a.renderer.info.render.calls;
    ns.stars.visible = on.s; ns.moon.visible = on.m; a.renderer.render(a.scene3d, a.camera);
    return { msOn: +med(t.on).toFixed(1), msOff: +med(t.off).toFixed(1), callsOn, callsOff };
  }).catch((e) => ({ error: String(e) }));
  if (cost) { rows.push({ cost }); console.log('cost', JSON.stringify(cost)); }
} finally {
  fs.writeFileSync(path.join(out, `${tag}.json`), JSON.stringify({ viewport, year: YEAR, time: TIME, before: BEFORE || null, computedMoon: moon, errors, rows }, null, 1) + '\n');
  await browser.close(); server.close();
}
if (errors.length) { console.error('FAIL page errors:\n ' + errors.join('\n ')); process.exit(1); }
console.log('PASS', tag);
