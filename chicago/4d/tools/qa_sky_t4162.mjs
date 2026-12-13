#!/usr/bin/env node
// T-4162 — the sky leftovers, photographed: the planets, the Milky Way, the Moon's light on
// the clouds and its picture in the water, the Moon's libration, and the Expert cloud
// controls. Boots a published year, stands at the spawn, and for each view sets an hour,
// optionally the Expert cloud settings, looks where it says and writes a JPEG and a JSON of
// what took effect.
//   node tools/qa_sky_t4162.mjs                                  # desktop 1280x800, 1835
//   QA_PHONE=1 node tools/qa_sky_t4162.mjs                       # phone 390x780
//   QA_BEFORE=origin/dev node tools/qa_sky_t4162.mjs             # the renderer files this
//                                                                  change touched, as on that ref
//   QA_VIEWS='[["name","21:30",az,el,{"cover":0.8}]]' ...       # views to take
// Serves ../../site/4d (tools/publish.sh); SMOKE_ROOT overrides.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const root = process.cwd();
const require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = path.resolve(root, process.env.SMOKE_ROOT || '../../site/4d');
const out = process.env.QA_OUT || '/tmp/qa-sky-4162';
fs.mkdirSync(out, { recursive: true });
const YEAR = process.env.QA_YEAR || '1835';
const phone = !!process.env.QA_PHONE;
const BEFORE = process.env.QA_BEFORE || '';
const BOOT_MS = Number(process.env.QA_BOOT_MS) || 420000;
const VIEWS = JSON.parse(process.env.QA_VIEWS || JSON.stringify([
  // name, local mean time, azimuth, elevation, Expert cloud settings
  ['moon-west', '21:00', 262, 14, null],
  ['moon-water', '21:00', 257, -18, { lift: 14 }],
  ['moon-zoom', '21:00', 256.6, 26, { fov: 2.5 }],
  // A change of weather marches its new sky on the next view: a first look to let it land.
  ['milky-way-warm', '23:40', 180, 62, { weather: 'clear' }],
  ['milky-way', '23:40', 180, 62, { weather: 'clear' }],
  ['day', '14:00', 220, 20, null],
  ['day-overcast', '14:00', 220, 20, { cover: 0.95 }],
  ['day-wisps', '14:00', 220, 20, { cover: 0.55, wisp: 1 }],
  ['water-reflect-0', '14:00', 262, -22, { cover: 0.6, reflect: 0, lift: 14 }],
  ['water-reflect-2', '14:00', 262, -22, { cover: 0.6, reflect: 2, lift: 14 }],
]));
// The renderer files this change touched, served as they are on BEFORE.
const changed = BEFORE
  ? execFileSync('git', ['diff', '--name-only', BEFORE, '--', 'renderers/web/js'], { cwd: root, encoding: 'utf8' })
    .split('\n').filter(Boolean).map((f) => f.replace(/^.*renderers\/web\//, ''))
  : [];
const beforeFiles = {};
for (const f of changed) {
  try {
    beforeFiles[f] = execFileSync('git', ['show', `${BEFORE}:chicago/4d/renderers/web/${f}`], { cwd: root, maxBuffer: 64 << 20 });
  } catch { /* new on this branch: nothing on BEFORE imports it */ }
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const hit = BEFORE && Object.keys(beforeFiles).find((f) => url.endsWith(`/${f}`));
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
const viewport = phone ? { width: 390, height: 780 } : { width: 1280, height: 800 };
const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone });
const page = await context.newPage();
page.setDefaultTimeout(BOOT_MS);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const tag = `${phone ? 'phone' : 'desktop'}-${YEAR}-${BEFORE ? 'before' : 'after'}`;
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
  await page.waitForTimeout(8000);
  await page.evaluate(() => { __chicago4d.renderer.setAnimationLoop(null); });
  await page.evaluate(() => __chicago4d.world.nightSky?.loaded);
  for (const [name, time, az, el, expert] of VIEWS) {
    const r = await page.evaluate(({ time, az, el, expert }) => {
      const a = __chicago4d; const cam = a.camera; const c = a.world.clouds;
      c?.setWeather?.(expert?.weather ? { cover: expert.weather } : null);
      if (c?.setExpert) {
        c.setExpert({ cover: expert?.cover ?? null, wisp: expert?.wisp ?? null });
        c.setReflection(expert?.reflect ?? 1);
      }
      const mwm = a.world.nightSky?.milkyWay?.material;
      if (expert?.mwGain && mwm) mwm.uniforms.uColor.value.multiplyScalar(expert.mwGain);
      if (expert?.mwDebug && mwm) {
        const out = { red: 'vec4(1.0, 0.0, 0.0, 1.0)', tex: 'vec4(vec3(texture2D(uMap, uv).r), 1.0)', cc: 'vec4(vec3(chiCloudClear(d)), 1.0)', ext: 'vec4(vec3(ext), 1.0)', fade: 'vec4(vec3(uFade), 1.0)' }[expert.mwDebug];
        mwm.fragmentShader = mwm.fragmentShader.replace(/gl_FragColor = [^;]*;/, `gl_FragColor = ${out};`);
        mwm.needsUpdate = true;
      }
      a.timeOfDay.set(time, { transient: true });
      for (let i = 0; i < 3; i++) a.step();
      const d = { x: Math.sin(az * Math.PI / 180) * Math.cos(el * Math.PI / 180), y: Math.sin(el * Math.PI / 180), z: -Math.cos(az * Math.PI / 180) * Math.cos(el * Math.PI / 180) };
      const fov0 = cam.fov; const y0 = cam.position.y;
      if (expert?.lift) cam.position.y += expert.lift;
      if (expert?.fov) { cam.fov = expert.fov; cam.updateProjectionMatrix(); }
      cam.lookAt(cam.position.x + d.x, cam.position.y + d.y, cam.position.z + d.z); cam.updateMatrixWorld();
      a.world.aim(cam); a.world.updateClouds(cam, 0);
      const mwMesh = a.world.nightSky?.milkyWay; const mwWas = mwMesh?.visible;
      if (expert?.noMilkyWay && mwMesh) mwMesh.visible = false;
      a.renderer.render(a.scene3d, cam);
      if (mwMesh) mwMesh.visible = mwWas;
      if (expert?.mwGain && mwm) mwm.uniforms.uColor.value.multiplyScalar(1 / expert.mwGain);
      if (expert?.fov) { cam.fov = fov0; cam.updateProjectionMatrix(); }
      cam.position.y = y0;
      const m = a.world.moon?.moon;
      const ns = a.world.nightSky?.state;
      return {
        sun: a.world.describe(),
        moon: m ? { az: +m.azimuthDeg.toFixed(1), el: +m.elevationDeg.toFixed(1), lit: +m.illuminated.toFixed(3) } : null,
        share: a.world.moon?.share ?? null,
        night: ns ? {
          stars: ns.starsShown, lim: +ns.limitingMag.toFixed(2), moonVisible: ns.moonVisible,
          milkyWay: ns.milkyWay ?? null, planets: ns.planets ?? null,
          libration: ns.libration ? Object.fromEntries(Object.entries(ns.libration).map(([k, v]) => [k, +v.toFixed(2)])) : null,
        } : null,
        clouds: c ? { litBy: c.litBy ?? null, look: c.look ?? null } : null,
        calls: a.renderer.info.render.calls,
        mw: (() => { const m = a.world.nightSky?.milkyWay; const u = m?.material?.uniforms; return m ? { visible: m.visible, map: u.uMap.value?.image ? [u.uMap.value.image.width, u.uMap.value.image.height] : null, fade: u.uFade.value, radius: u.uRadius?.value, far: cam.far, color: u.uColor.value.toArray(), inScene: !!m.parent } : null; })(),
      };
    }, { time, az, el, expert });
    await page.evaluate(() => { const t = document.getElementById('look-tag'); if (t) t.style.visibility = 'hidden'; });
    const file = `${tag}-${name}.jpg`;
    await page.screenshot({ path: path.join(out, file), type: 'jpeg', quality: 85, timeout: 240000 });
    rows.push({ view: name, time, az, el, expert, file, ...r });
    console.log(name, JSON.stringify(r));
  }
  // Settings › Show › Weather in Expert mode: the three cloud rows (after only).
  if (!process.env.QA_NO_SETTINGS) {
    await page.evaluate(async () => {
      const a = __chicago4d; a.researcher?.set?.(true);
      const nav = a.navigator ?? a.navigatorUi;
      await nav?.select?.('settings', { focus: true });
      document.getElementById('set-tab-show')?.click();
    });
    await page.waitForTimeout(1500);
    const shown = await page.evaluate(() => {
      (document.getElementById('s-cloud-reflect') ?? document.getElementById('s-clouds'))?.scrollIntoView({ block: 'center' });
      return ['s-clouds', 's-cloud-cover', 's-cloud-wisps', 's-cloud-reflect'].map((id) => [id, !!document.getElementById(id)?.checkVisibility?.()]);
    });
    await page.waitForTimeout(600);
    const file = `${tag}-settings.jpg`;
    await page.screenshot({ path: path.join(out, file), type: 'jpeg', quality: 85, timeout: 240000 });
    rows.push({ view: 'settings', file, shown });
    console.log('settings', JSON.stringify(shown));
  }
} finally {
  fs.writeFileSync(path.join(out, `${tag}.json`), JSON.stringify({ viewport, year: YEAR, before: BEFORE || null, errors, rows }, null, 1) + '\n');
  await browser.close(); server.close();
}
if (errors.length) { console.error('FAIL page errors:\n ' + errors.join('\n ')); process.exit(1); }
console.log('PASS', tag);
