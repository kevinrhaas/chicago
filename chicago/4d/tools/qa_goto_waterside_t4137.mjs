// T-4137 (the owner's 1871 walk, 2026-12-11): Go to the north pier, an Illinois Central slip or a
// lumber canal set the visitor down "in a pit with the ground drawn overhead" or "standing on the
// water". This walks EVERY Go to place that is a pier, a slip or a canal through the app's own
// picker (goToTarget, travel set to Instantly) in the published 1871 app, and fails a place where
//   - the camera is not at eye height over the floor it stands on, or that floor is the water;
//   - the floor is less than 2 m over the water (on the cut's bank, under the town's grade);
//   - the ground drawn round it (terrain, grounds, streets, quays within 12 m) reaches the eye:
//     the visitor is in a pit with the ground over the head, or
//   - no water is in view ahead (within 35 degrees of the facing and 60 m out).
//   node tools/qa_goto_waterside_t4137.mjs            (after tools/publish.sh)
//   QA_PHONE=1 for 390x780 (touch). QA_OUT=dir for a picture of each landing.
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { isWaterside } from './build_goto_places.mjs';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = await import('/opt/node-tools/node_modules/playwright/index.mjs')); }
const site = path.resolve(root, process.env.QA_SITE || '../../site/4d');
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'goto-waterside-4137');
const PHONE = !!process.env.QA_PHONE;
const tag = PHONE ? 'phone' : 'desktop';
fs.mkdirSync(out, { recursive: true });
const places = JSON.parse(fs.readFileSync(path.join(site, 'data/goto/1871.json'), 'utf8')).places.filter(isWaterside);
if (places.length < 11) { console.error(`QA FAIL: only ${places.length} pier, slip and canal places in Go to`); process.exit(1); }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let p = path.join(site, url);
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, proxy, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-certificate-errors'] });
let failed = false;
try {
  const context = await browser.newContext(PHONE ? { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, ignoreHTTPSErrors: true }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, ignoreHTTPSErrors: true });
  const page = await context.newPage(); page.setDefaultTimeout(900000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/1871/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 900000, polling: 1000 });
  await page.evaluate(() => { const a = __chicago4d; a.welcome.enter('spawn'); document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click(); a.renderer.setAnimationLoop(null); a.step(); });
  for (const place of places) {
    const res = await page.evaluate(async (id) => {
      const THREE = await import('three');
      const a = __chicago4d; a.setTravelMode('instantly');
      const ok = a.goToTarget({ kind: 'place', id });
      // the ground's reach and the town's tiles follow the visitor: a few frames to settle
      for (let i = 0; i < 40; i++) { a.step(); await new Promise((r) => setTimeout(r, 16)); }
      const w = a.walker.state, t = a.terrain;
      const eye = w.eyeY - w.groundY;
      const floorIsWater = t.isWater(w.e, w.n) && !(w.groundY > 0.5);
      // the ground drawn round the visitor (terrain, the grounds, the streets and quays), read
      // straight down from above on rings out to 12 m: none of it may stand within half a metre
      // of the eye, or the visitor is in a pit with the ground over the head
      const GROUND = /terrain|grounds|1871_(dirt|woodblock|setts|plank|yard|flag)/;
      const ground = [];
      a.scene3d.traverseVisible((o) => { if (o.isMesh && !o.isInstancedMesh && !/water/.test(o.name) && GROUND.test(`${o.name} ${o.material?.name ?? ''}`)) ground.push(o); });
      const rc = new THREE.Raycaster(); rc.far = 400;
      const over = [];
      for (const r of [3, 6, 9, 12]) for (let k = 0; k < 12; k++) {
        const ang = (k * Math.PI) / 6;
        rc.set(new THREE.Vector3(w.e + r * Math.sin(ang), 200, -(w.n + r * Math.cos(ang))), new THREE.Vector3(0, -1, 0));
        for (const o of ground) {
          let h = null; try { h = rc.intersectObject(o, false)[0]; } catch { /* not raycastable */ }
          if (h && h.point.y > w.eyeY - 0.5) over.push(`${o.name || o.material?.name} at ${h.point.y.toFixed(2)} m, ${r} m off`);
        }
      }
      // water in view: within 35 degrees of the facing, 60 m out
      const yaw = ((-w.yaw * 180) / Math.PI + 360) % 360;
      let water = false;
      for (let da = -35; da <= 35 && !water; da += 5) {
        const r0 = ((yaw + da) * Math.PI) / 180;
        for (let r = 2; r <= 60 && !water; r += 2) water = t.isWater(w.e + r * Math.sin(r0), w.n + r * Math.cos(r0));
      }
      return { ok, at: [Math.round(w.e * 10) / 10, Math.round(w.n * 10) / 10], floor: Math.round(w.groundY * 100) / 100,
        eye: Math.round(eye * 100) / 100, bearing: Math.round(yaw), floorIsWater, over: over.slice(0, 4), water };
    }, place.id);
    const why = [];
    if (!res.ok) why.push('Go to refused it');
    if (Math.hypot(res.at[0] - place.e, res.at[1] - place.n) > 4) why.push(`set down ${res.at} not at its stand ${place.e},${place.n}`);
    if (res.floorIsWater) why.push('standing on the water');
    if (!(res.eye > 1.4 && res.eye < 2.0)) why.push(`eye ${res.eye} m over the floor`);
    if (!(res.floor >= 2.0)) why.push(`floor ${res.floor} m over the water: on the bank, under the town's grade`);
    if (res.over.length) why.push(`below the ground drawn round it: ${res.over.join(', ')}`);
    if (!res.water) why.push('no water in view ahead');
    console.log(`${why.length ? 'FAIL' : 'ok  '} ${place.id} ${JSON.stringify(res)}${why.length ? ` — ${why.join('; ')}` : ''}`);
    if (why.length) failed = true;
    await page.evaluate(() => { const a = __chicago4d; a.hud?.setPanel?.(false); document.getElementById('nav-close')?.click(); a.step(); });
    await page.screenshot({ path: path.join(out, `${tag}-${place.id.replace(/[^a-z0-9]+/gi, '-')}.jpg`), quality: 80, timeout: 300000 });
  }
  console.log('pageerrors', JSON.stringify(errors));
  if (errors.length) failed = true;
} finally {
  await browser.close(); server.close();
}
console.log(`${places.length} pier, slip and canal places walked; pictures in ${out}`);
if (failed) { console.error('QA FAIL'); process.exit(1); }
