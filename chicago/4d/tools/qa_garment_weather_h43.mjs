#!/usr/bin/env node
// T-4328 (People H43) — people's clothes in the weather, photographed in the real app under
// SwiftShader. Boots a year from the source tree, holds the clock and takes:
//   crowd-<state>.jpg        a street's middle bodies and cards, dry and in heavy rain
//   <who>-<m>m-<state>.jpg   one worker and one passerby at 3 and 10 m: dry, soaked, and drying
//                            (40, 120 and 300 s after the rain stops, stepped in closed form)
// With --before the server hands the app origin/dev's crowd.js, garment-weather.js and
// driven-assembly-loader.js, so the same frames show the town before this change.
//   node tools/qa_garment_weather_h43.mjs 1835 [--desktop] [--before] [--at e,n,yaw] [--out dir]
// Writes <out>/<tag>/... and <out>/<tag>/readings.json (the garments' numbers in each frame).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const argv = process.argv.slice(2);
const opt = (k, d = null) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const year = argv.find((a) => /^\d{4}$/.test(a)) ?? '1835';
const desktop = argv.includes('--desktop'), before = argv.includes('--before');
const tag = `${year}-${desktop ? 'desktop' : 'phone'}-${before ? 'before' : 'after'}`;
const out = path.join(opt('out', '/tmp/t4328'), tag);
const at = opt('at')?.split(',').map(Number) ?? null;
// --look e,n,lift: the crowd shots look down at (e, n) from `lift` m up, 14 m back toward the stand (the after run's knot, for its before twin).
let look = opt('look')?.split(',').map(Number) ?? null;
const BOOT_MS = Number(process.env.QA_BOOT_MS) || 1500000;
fs.mkdirSync(out, { recursive: true });
const OLD = new Map();
if (before) for (const f of ['crowd.js', 'garment-weather.js', 'driven-assembly-loader.js']) {
  OLD.set(`/renderers/web/js/${f}`, execFileSync('git', ['show', `origin/dev:chicago/4d/renderers/web/js/${f}`], { maxBuffer: 1 << 26 }));
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (OLD.has(url)) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(OLD.get(url)); return; }
  let p = path.join(root, url);
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const viewport = desktop ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const page = await (await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: !desktop, hasTouch: !desktop })).newPage();
page.setDefaultTimeout(BOOT_MS);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)); });
const t0 = Date.now();
const readings = { year, tag, frames: {} };
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=${year}`);
  await page.waitForFunction(() => window.__chicago4d?.ready === true, {}, { timeout: BOOT_MS, polling: 2000 });
  console.log('ready', Math.round((Date.now() - t0) / 1000), 's');
  await page.evaluate(async () => {
    const a = window.__chicago4d;
    for (let i = 0; i < 200 && a.welcome?.state !== 'world'; i++) { try { a.welcome.enter('spawn'); } catch {} await new Promise((r) => setTimeout(r, 250)); }
    document.exitPointerLock?.();
    window.__gw = await import(new URL('js/garment-weather.js', location.href).href);
    // Whether a line of sight is clear of the town's solid things: meshes by their triangles, a
    // batched town (whose instances three cannot always ray) by each instance's box.
    const THREE = await import('three');
    window.__qaHits = (from, to, skip = null) => {
      const ray = new THREE.Raycaster(), dir = to.clone().sub(from), d = dir.length();
      ray.set(from, dir.normalize()); ray.far = d;
      const hits = [], box = new THREE.Box3(), m = new THREE.Matrix4(), hit = new THREE.Vector3();
      a.scene3d.traverseVisible((o) => {
        if (!o.isMesh || o.isSprite || o.isInstancedMesh || /rain|splash|precip|cloud|sky|crowd|weather|ground|terrain|water|road|street|walk|paving|yard|decal/i.test(o.name ?? '')) return;
        for (let q = o; q; q = q.parent) if (q === skip) return;
        if (o.isBatchedMesh) {
          const n = o.instanceCount ?? o._instanceInfo?.length ?? 0;
          for (let i = 0; i < n; i++) {
            try {
              const g = o.getGeometryIdAt(i); if (g == null || g < 0) continue;
              o.getMatrixAt(i, m); o.getBoundingBoxAt(g, box); box.applyMatrix4(m).applyMatrix4(o.matrixWorld);
              if (box.max.y - box.min.y < 1.2) continue;
              if (ray.ray.intersectBox(box, hit) && hit.distanceTo(from) < d) hits.push({ distance: hit.distanceTo(from), object: o });
            } catch { /* an empty slot */ }
          }
          return;
        }
        try { ray.intersectObject(o, false, hits); } catch { /* a mesh three cannot ray */ }
      });
      return hits.sort((p, q) => p.distance - q.distance);
    };
  });
  await page.evaluate(([at]) => { const w = window.__chicago4d.walker; w.teleport(at ? { local_e: at[0], local_n: at[1], yaw_deg: at[2], pitch_deg: -2 } : { pitch_deg: -2 }); }, [at]);
  for (let i = 0; i < 50; i++) { await page.evaluate(() => window.__chicago4d.step?.()); await page.waitForTimeout(400); }
  const RAIN = { precip: 'rain', intensity: 0.9, falling: true, wet: 1, puddles: 0.9, tempF: 58, windMps: 4 };
  const DRYING = (k) => ({ precip: 'none', intensity: 0, falling: false, wet: Math.max(0, 1 - k), puddles: Math.max(0, 0.9 - k), tempF: 62, windMps: 3 });
  // The weather, by hand, and every person's clothes and the town's wet put there at once.
  const setWeather = async (w, { snap = true, wet = null } = {}) => page.evaluate(([w, snap, wet]) => {
    const a = window.__chicago4d, s = a.hud.settings;
    Object.assign(s, w.falling ? { weather: 'manual', weatherFalling: true, weatherPrecip: 'rain', weatherIntensity: w.intensity, weatherWind: w.windMps, weatherCloud: 'overcast' }
      : { weather: 'manual', weatherFalling: false, weatherPrecip: 'none', weatherIntensity: 0, weatherWind: w.windMps, weatherCloud: 'broken' });
    a.weather.refresh();
    const u = a.weather.wetness.uniforms.chiWetP.value;
    a.weather.wetness.set({ wet: wet ?? w.wet, puddles: w.puddles, rain: w.falling ? w.intensity : 0, snap: true }); a.weather.wetness.update(0.001);
    if (snap) window.__gw.stepGarmentWeather(0, w, { snap: true });
    return { wet: u.x, puddles: u.y };
  }, [w, snap, wet]);
  const held = async (on) => page.evaluate((on) => { const a = window.__chicago4d; a.setAnimationHold?.(on); a.setHeldStreets?.(on); }, on);
  const settle = async (n = 6) => { for (let i = 0; i < n; i++) { await page.evaluate(() => window.__chicago4d.step?.()); await page.waitForTimeout(250); } };
  const shoot = async (name) => {
    await page.evaluate(() => {
      const a = window.__chicago4d, L = window.__qaLook;
      a.world.aim(a.camera);
      // The crowd shots: over the fences, garden plants and roofs, looking down on the knot.
      // The tiers stay those the walker's eye 45 m off chose (crowd.js steps on that camera); only
      // the picture is taken from over the knot, 14 m back toward the walker and `lift` m up.
      if (L) {
        const p = a.camera.position, gy = p.y - (a.walker.state.eyeHeight ?? 1.6);
        const de = p.x - L.e, dn = -p.z - L.n, d = Math.hypot(de, dn) || 1;
        p.set(L.e + de / d * 14, gy + L.lift, -(L.n + dn / d * 14));
        a.camera.lookAt(L.e, gy + 0.9, -L.n); a.camera.updateMatrixWorld(true);
      }
      a.renderer.render(a.scene3d, a.camera);
    });
    const file = path.join(out, `${name}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 240000 });
    readings.frames[name] = await page.evaluate(() => {
      const a = window.__chicago4d, c = a.crowd?.census?.() ?? {};
      return { mid: c.mid ?? null, far: c.far ?? null, kept: window.__gw.garmentWeatherCount(), wet: a.weather.wetness.uniforms.chiWetP.value.x };
    });
    console.log('wrote', file, JSON.stringify(readings.frames[name]));
  };

  // 1. The street: its middle bodies and cards, dry and in the rain.
  await held(true);
  await page.evaluate(() => window.__chicago4d.renderer.setAnimationLoop(null));
  for (let i = 0; i < 60 && await page.evaluate(() => window.__chicago4d.heldStreetsPending?.() ?? 0) > 0; i++) await settle(2);
  // A long lens down the street, so the middle bodies (28-110 m) and the cards past them fill the frame.
  const lens = async (fov) => page.evaluate((fov) => { const c = window.__chicago4d.camera; c.userData.qaFov ??= c.fov; c.fov = fov ?? c.userData.qaFov; c.updateProjectionMatrix(); }, fov);
  // A stand with a clear sight of the most people out 40-120 m off (the day's listing, human-days.js):
  // round the densest knot of them, eight bearings at 55 m, the first whose line to it is clear.
  const aim = at ? { at } : await page.evaluate(async () => {
    const a = window.__chicago4d, w = a.walker.state, THREE = await import('three');
    let list = [];
    try { list = a.days?.outdoors?.({ e: w.e, n: w.n }, 600, 3000) ?? []; } catch { list = []; }
    const pts = list.map((o) => [o.at?.e ?? o.path?.[0]?.[0], o.at?.n ?? o.path?.[0]?.[1]]).filter(([e]) => Number.isFinite(e));
    let best = null;
    for (const p of pts) {
      const near = pts.filter((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 30).length;
      if (!best || near > best.near) best = { e: p[0], n: p[1], near };
    }
    if (!best) return { listed: list.length };
    const gy = w.groundY ?? 0;
    for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) {
      const h = deg * Math.PI / 180, e = best.e + Math.sin(h) * 55, n = best.n + Math.cos(h) * 55;
      const from = new THREE.Vector3(e, gy + 1.7, -n), to = new THREE.Vector3(best.e, gy + 1.2, -best.n);
      const d = to.distanceTo(from);
      if (window.__qaHits(from, to).some((h) => h.distance < d - 8)) continue;
      if (window.__qaHits(from, from.clone().add(new THREE.Vector3(0, 12, 0))).length) continue;
      a.walker.teleport({ local_e: e, local_n: n, yaw_deg: (deg + 180) % 360, pitch_deg: -1 });
      return { e, n, yaw: (deg + 180) % 360, knot: best, listed: list.length };
    }
    return { knot: best, listed: list.length, clear: false };
  });
  console.log('crowd aim', JSON.stringify(aim));
  readings.crowdAim = aim;
  if (!at) { await held(false); await settle(12); await held(true); }
  for (let i = 0; i < 60 && await page.evaluate(() => window.__chicago4d.heldStreetsPending?.() ?? 0) > 0; i++) await settle(2);
  // Then, among the people the crowd draws now: the thickest knot of middle bodies (not built
  // whole) out in the open (nothing over them), the walker 45 m off where nothing is over him;
  // the picture is taken from over the knot (shoot, __qaLook), so fences and houses stay out of it.
  if (!at) {
    const near = await page.evaluate(async () => {
      const a = window.__chicago4d, THREE = await import('three'), gy = a.walker.state.groundY ?? 0;
      const open = (e, n) => { const f = new THREE.Vector3(e, gy + 0.6, -n); return !window.__qaHits(f, f.clone().add(new THREE.Vector3(0, 15, 0))).length; };
      const mids = (a.crowd?.sample?.(600) ?? []).filter((p) => p.wm > .5 && !p.built && !p.gone && open(p.e, p.n));
      let best = null;
      for (const p of mids) {
        const k = mids.filter((q) => Math.hypot(q.e - p.e, q.n - p.n) < 12).length;
        if (!best || k > best.k) best = { e: p.e, n: p.n, k };
      }
      if (!best) return { mids: mids.length };
      for (let deg = 0; deg < 360; deg += 20) {
        const h = deg * Math.PI / 180, e = best.e + Math.sin(h) * 45, n = best.n + Math.cos(h) * 45;
        if (!open(e, n)) continue;
        a.walker.teleport({ local_e: e, local_n: n, yaw_deg: (deg + 180) % 360, pitch_deg: -1 });
        return { e, n, yaw: (deg + 180) % 360, knot: best, mids: mids.length };
      }
      return { knot: best, mids: mids.length, clear: false };
    });
    console.log('crowd knot', JSON.stringify(near));
    readings.crowdKnot = near;
    if (near.knot) look = [near.knot.e, near.knot.n, Number(opt('lift', '7'))];
    for (let i = 0; i < 60 && await page.evaluate(() => window.__chicago4d.heldStreetsPending?.() ?? 0) > 0; i++) await settle(2);
  }
  if (look) { await page.evaluate(([e, n, lift]) => { window.__qaLook = { e, n, lift }; }, look); console.log('crowd look', look.join(',')); readings.crowdLook = look; }
  await lens(Number(opt('fov', '16')));
  await setWeather(DRYING(1)); await settle(3); await shoot('crowd-dry');
  await setWeather(RAIN); await settle(3); await shoot('crowd-rain');
  await lens(null);
  await page.evaluate(() => { window.__qaLook = null; });
  if (process.argv.includes('--crowd-only')) {
    fs.writeFileSync(path.join(out, 'readings.json'), JSON.stringify(readings, null, 1));
    await browser.close(); server.close?.(); process.exit(0);
  }

  // 2. A worker and a passerby, built whole, standing: at 3 and 10 m, dry, soaked, drying.
  // Anyone in the town by their work (garment-weather.js jobOf); go near, let them build, then
  // stand where nothing (another person, a wall) is between the eye and them.
  const jobsOf = () => page.evaluate(() => {
    const a = window.__chicago4d, G = window.__gw;
    return (a.humans?.actors ?? []).filter((x) => Number.isFinite(x.e) && !x.indoors && !x.disposed && x.state !== 'walking')
      .map((x) => ({ id: x.id, e: x.e, n: x.n, heading: x.heading ?? 0, state: x.state, task: x.task ?? null,
        job: x.garmentWeather?.job ?? G.jobOf({ task: x.task ?? null, role: x.identity?.role ?? x.instance?.role ?? null, occupation: x.person?.occupation ?? null, asset: x.instance?.appearance?.asset_id ?? null }) }));
  });
  const all = await jobsOf();
  const byJob = (jobs) => all.filter((x) => jobs.includes(x.job));
  const pickList = { worker: [...byJob(['labour']), ...byJob(['carter', 'trade'])], passer: byJob(['passerby', 'gentry']) };
  console.log('candidates', JSON.stringify({ n: all.length, worker: pickList.worker.length, passer: pickList.passer.length }));
  readings.people = {};
  const stand = async (p, m) => page.evaluate(async ([id, m]) => {
    const a = window.__chicago4d, THREE = await import('three');
    const x = a.humans.actors.find((q) => q.id === id);
    if (!x?.body) return null;
    const target = new THREE.Vector3(), from = new THREE.Vector3();
    x.root.updateMatrixWorld(true);
    new THREE.Box3().setFromObject(x.root).getCenter(target);
    const eye = a.walker.state.eyeHeight ?? 1.6, gy = x.root.getWorldPosition(new THREE.Vector3()).y;
    for (const off of [0, 35, -35, 70, -70, 110, -110, 180]) {
      const h = ((x.heading ?? 0) + off) * Math.PI / 180, e = x.e + Math.sin(h) * m, n = x.n + Math.cos(h) * m;
      from.set(e, gy + eye, -n);
      const d = target.distanceTo(from);
      // Nothing solid between, the stand itself not inside anything (a ray up out of it).
      if (window.__qaHits(from, target, x.root).some((h) => h.distance < d - 0.6)) continue;
      if (window.__qaHits(from, from.clone().add(new THREE.Vector3(0, 12, 0))).length) continue;
      a.walker.teleport({ local_e: e, local_n: n, yaw_deg: ((x.heading ?? 0) + off + 180) % 360, pitch_deg: m < 5 ? -6 : -2 });
      return { off, e, n };
    }
    return null;
  }, [p.id, m]);
  for (const who of ['worker', 'passer']) {
    let p = null, spot = null;
    for (const c of pickList[who].slice(0, 6)) {
      await page.evaluate(([c]) => { const a = window.__chicago4d, h = (c.heading * Math.PI) / 180;
        a.walker.teleport({ local_e: c.e + Math.sin(h) * 6, local_n: c.n + Math.cos(h) * 6, yaw_deg: (c.heading + 180) % 360, pitch_deg: -4 }); }, [c]);
      await held(false);
      for (let i = 0; i < 40 && !(await page.evaluate((id) => !!window.__chicago4d.humans.actors.find((q) => q.id === id)?.body, c.id)); i++) await settle(2);
      await held(true);
      spot = await stand(c, 3);
      if (spot) { p = c; break; }
    }
    if (!p) { console.log('no clear', who); continue; }
    readings.people[who] = p;
    console.log(who, JSON.stringify(p));
    for (const m of [3, 10]) {
      if (m !== 3) { spot = await stand(p, m); if (!spot) { console.log('no clear view at', m, 'm'); continue; } }
      await settle(2);
      await setWeather(DRYING(1)); await settle(2); await shoot(`${who}-${m}m-1-dry`);
      await setWeather(RAIN); await settle(2); await shoot(`${who}-${m}m-2-soaked`);
      // Drying: the rain stops; the clothes are stepped on in closed form as the street dries.
      let tPrev = 0;
      for (const [i, t] of [[3, 40], [4, 120], [5, 300]]) {
        await page.evaluate(([t0, t1]) => {
          for (let s = t0; s < t1; s++) {
            const k = Math.min(1, s / 300);
            window.__gw.stepGarmentWeather(1, { precip: 'none', intensity: 0, falling: false, wet: Math.max(0, 1 - k), puddles: Math.max(0, .9 - k), tempF: 62, windMps: 3 });
          }
        }, [tPrev, t]);
        tPrev = t;
        await setWeather(DRYING(Math.min(1, t / 300)), { snap: false });
        await settle(2); await shoot(`${who}-${m}m-${i}-drying-${t}s`);
      }
    }
  }
} catch (err) {
  errors.push('harness: ' + (err?.stack ?? err));
} finally {
  readings.errors = errors;
  readings.seconds = Math.round((Date.now() - t0) / 1000);
  fs.writeFileSync(path.join(out, 'readings.json'), JSON.stringify(readings, null, 1));
  console.log('errors', errors.length, errors.slice(0, 8));
  await browser.close(); server.close();
}
