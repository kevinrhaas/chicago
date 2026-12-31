/**
 * fleet_shots_1871.mjs — the 1871 port's hulls close up, before and after their wear (T-3553 boats,
 * Kevin 2026-12-04: "these boats all look too clean single color give them weathering and character").
 *
 *   bash tools/publish.sh && node tools/fleet_shots_1871.mjs      (run from chicago/4d)
 *   QA_VIEWPORT=desktop|mobile    one viewport only
 *   QA_TAG=before|after           the frames' name prefix (default after)
 *   QA_BEFORE_REF=<git ref>       serve the vessel shader and the fleet from that ref (a before)
 *   QA_OUT=<dir>                  where frames go (default /tmp/fleet-shots)
 *   QA_STANDS=a,b                 only these stands
 *
 * Serves ../../site/4d, boots /1871/ (Full on a 1280 x 800 desktop, Light on a 390 x 780 phone),
 * holds the sun at 15 July 1871 16:00, and shoots fixed stands over the main river. Fails on a page
 * error or a failed request.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const require = createRequire(path.join(root, 'tools/qa.mjs'));
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const site = process.env.QA_SITE ? path.resolve(process.env.QA_SITE) : path.resolve(root, '../../site/4d');
const tag = process.env.QA_TAG || 'after';
const out = process.env.QA_OUT || '/tmp/fleet-shots';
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

// [name, eye (E, N, metres above the water), target (E, N, metres above the water)]
const STANDS = [
  ['tug-close', [939, 152, 2.4], [927, 163, 1.4]],
  ['propeller-close', [646, 70, 4.5], [627, 88, 2.4]],
  ['quay-row', [925, 150, 7], [960, 95, 1.5]],
  ['schooners-up-river', [1262, 192, 3.5], [1240, 214, 2.0]],
  ['navarino', [1522, 176, 3.0], [1505, 196, 2.2]],
  // Kevin 2026-12-25: the river's brown water off its mouth, and the north shore's clean water
  ['harbour-plume', [1555, 560, 150], [2010, -20, 0]],
  ['north-shore', [1500, 900, 260], [1050, 1900, 0]],
];

const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
let failed = null;
try {
  for (const [label, viewport, detail] of [['desktop', { width: 1280, height: 800 }, 'full'], ['mobile', { width: 390, height: 780 }, 'light']]) {
    if (process.env.QA_VIEWPORT && process.env.QA_VIEWPORT !== label) continue;
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: label === 'mobile', hasTouch: label === 'mobile' });
    const page = await context.newPage();
    page.setDefaultTimeout(300000);
    const errors = [], bad = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e)));
    page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.url()}:${r.status()}`); });
    if (process.env.QA_BEFORE_REF) {
      const old = (rel) => execFileSync('git', ['show', `${process.env.QA_BEFORE_REF}:chicago/4d/${rel}`], { maxBuffer: 1 << 28 });
      for (const f of ['vessel-model.js', 'fleet-model.js', 'fleet.js', 'river-water-1871.js', 'boat-pilot.js', 'main.js', 'context.js']) {
        await page.route(`**/js/${f}`, (r) => r.fulfill({ body: old(`renderers/web/js/${f}`), contentType: 'text/javascript' }));
      }
    }
    await page.goto(`http://127.0.0.1:${server.address().port}/1871/`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
    const boot = await page.evaluate(() => ({ ready: __chicago4d.ready, error: __chicago4d.error, scene: __chicago4d.scene?.id }));
    if (!boot.ready || boot.scene !== '1871') throw Error(JSON.stringify(boot));
    await page.waitForFunction(() => window.__chicago4d?.welcome.state === 'welcome', null, { timeout: 900000, polling: 1000 });
    await page.evaluate(async ({ d }) => {
      const a = __chicago4d;
      if (!a.welcome.enter('spawn')) throw Error('welcome entry failed');
      document.exitPointerLock?.();
      document.getElementById('control-help-gotit')?.click();
      a.renderer.setAnimationLoop(null);
      await a.setDetail(d);
      a.world.setSun({ date: '1871-07-15', time: '16:00' });
      a.step();
    }, { d: detail });
    await page.waitForFunction(() => document.getElementById('gate').hidden).catch(() => {});
    const shoot = (args) => page.evaluate(({ eye, target }) => {
      const a = __chicago4d;
      a.setFly(true);
      a.walker.teleport({ local_e: eye[0], local_n: eye[1], altitude_m: eye[2],
        yaw_deg: Math.atan2(target[0] - eye[0], target[1] - eye[1]) * 180 / Math.PI, pitch_deg: 0 });
      for (let i = 0; i < 3; i++) a.step(0.05);
      a.navigator?.dock?.();
      for (const el of document.querySelectorAll('#look-tag')) el.hidden = true;
      a.camera.position.set(eye[0], eye[2], -eye[1]);
      a.camera.lookAt(target[0], target[2], -target[1]);
      a.camera.updateMatrixWorld();
      a.world.follow(a.camera.position);
      a.world.aim(a.camera);
      a.renderer.render(a.scene3d, a.camera);
      const st = a.stats();
      return { fleet: a.vessels?.census ?? null, stats: { triangles: st.triangles, drawCalls: st.drawCalls ?? st.calls },
        problems: (a.problems ?? []).filter((p) => /fleet|vessel|pilot|swing/.test(String(p))).slice(-6).map(String) };
    }, args);
    const only = process.env.QA_STANDS ? new Set(process.env.QA_STANDS.split(',')) : null;
    for (const [name, eye, target] of STANDS) {
      if (only && !only.has(name)) continue;
      await shoot({ eye, target });
      await page.waitForTimeout(1500);
      const observation = await shoot({ eye, target });
      await page.screenshot({ path: path.join(out, `${tag}-${label}-${name}.jpg`), type: 'jpeg', quality: 86, timeout: 300000 });
      console.log(label, name, JSON.stringify(observation).slice(0, 300));
    }
    await context.close();
    if (errors.length || bad.length) failed = `${label}: ${errors.length} page errors, ${bad.length} failed requests: ${[...errors, ...bad].slice(0, 6).join(' | ')}`;
  }
} finally {
  await browser.close();
  server.close();
}
if (failed) { console.error(`FAIL ${failed}`); process.exit(1); }
console.log('fleet_shots_1871: PASS');
