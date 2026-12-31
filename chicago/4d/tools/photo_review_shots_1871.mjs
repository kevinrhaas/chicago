/**
 * photo_review_shots_1871.mjs: T-4530, T-4531 and T-4533 (the 2026-12-22 citywide photo review), from
 * greenery_shots_1871.mjs (the same serve, clock hold and HUD hide). A diagnostic, not a gate: it serves
 * a PUBLISHED mirror, opens the 1871 scene at a held clock with the HUD hidden and stands at the fixed
 * stands below, so a before and an after are the same pose.
 *
 *   node tools/photo_review_shots_1871.mjs <site-root> <out-dir> [--label before|after]
 *        [--viewport desktop|mobile|both] [--detail full|balanced|light] [--stands a,b] [--clock HH:MM]
 */
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

async function loadPlaywright() {
  let ns;
  try {
    ns = await import('playwright');
  } catch {
    const root = execSync('npm root -g').toString().trim();
    ns = await import(path.join(root, 'playwright', 'index.js'));
  }
  return ns.chromium ? ns : ns.default;
}
const { chromium } = await loadPlaywright();

const FLAGS = new Set(['--viewport', '--detail', '--stands', '--label', '--season', '--fire', '--probe', '--clock']);
const argv = process.argv.slice(2);
const positional = [];
const flags = {};
for (let i = 0; i < argv.length; i++) {
  if (FLAGS.has(argv[i])) { flags[argv[i]] = argv[++i]; continue; }
  positional.push(argv[i]);
}
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/photo-review-1871');
const LABEL = flags['--label'] ?? 'after';
const DETAIL = flags['--detail'] ?? 'full';
const SEASON = flags['--season'] ?? null;
const FIRE = flags['--fire'] ?? null;
const CLOCK = flags['--clock'] ?? null;
// --probe 'x,y;x,y': after each shot, name what the screen pixels show (a raycast into the
// drawn scene), to identify an unexplained mark without guessing from its colour.
const PROBE = flags['--probe'] ? flags['--probe'].split(';').map((p) => p.split(',').map(Number)) : null;
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'both') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport']];
mkdirSync(OUT, { recursive: true });

// eye: [e, n, altitude]; target: [e, n, height]. Or a walk stand { local_e, local_n, yaw_deg, pitch_deg }.
const STANDS = [
  // T-4530: Lake Street. 107 (A. B. Van Cott & Co.) and 167-169 (H. M. Wilmarth & Bro.) on the south side,
  // facing north; 118 (Joseph West, north side) and 123 (B. F. Norris & Co.) are the controls.
  { name: 'lake-107', walk: { local_e: 645.8, local_n: -113, yaw_deg: 180, pitch_deg: 14 } },
  { name: 'lake-167', walk: { local_e: 412.2, local_n: -111, yaw_deg: 180, pitch_deg: 16 } },
  { name: 'lake-118', walk: { local_e: 611.7, local_n: -114, yaw_deg: 0, pitch_deg: 16 } },
  { name: 'lake-123', walk: { local_e: 597.9, local_n: -112, yaw_deg: 180, pitch_deg: 16 } },
  // T-4531: the Great Central Depot's carriage way, from the recorded frontage camera (the shed's frame,
  // docs/RESEARCH/great-central-1871/assemble.mjs) and at eye level in the lane and back from its far end.
  { name: 'depot-frontage', eye: [1236.23, -182.03, 15.2], target: [1246.97, -113.28, 13.2] },
  { name: 'depot-lane', walk: { local_e: 1254.3, local_n: -131.0, yaw_deg: 6, pitch_deg: 2 } },
  { name: 'depot-lane-reverse', walk: { local_e: 1270.0, local_n: -75.0, yaw_deg: 196, pitch_deg: 2 } },
  // T-4533: the Chicago Theological Seminary (Ashland and Warren), approach and reverse, and the
  // same-light controls at DeKoven, North and South (docs/RESEARCH/streets-1871/RESIDENTIAL-RUNS.md).
  { name: 'seminary-air', eye: [-2340, -470, 60], target: [-2425, -415, 2] },
  { name: 'seminary-top', eye: [-2420, -440, 170], target: [-2420, -400, 0] },
  { name: 'seminary-approach', walk: { local_e: -2496, local_n: -370.6, yaw_deg: 100, pitch_deg: 4 } },
  { name: 'seminary-reverse', walk: { local_e: -2446, local_n: -350, yaw_deg: 182, pitch_deg: 2 } },
  { name: 'seminary-runs', walk: { local_e: -2465.51, local_n: -562.08, yaw_deg: 0, pitch_deg: 3 } },
  { name: 'dekoven', walk: { local_e: -245.15, local_n: -1921.62, yaw_deg: 0, pitch_deg: 3 } },
  { name: 'north', walk: { local_e: 740.29, local_n: 1103.62, yaw_deg: 0, pitch_deg: 3 } },
  { name: 'south', walk: { local_e: 1047.62, local_n: -2517.21, yaw_deg: 270, pitch_deg: 3 } },
];
const only = flags['--stands'] ? new Set(flags['--stands'].split(',')) : null;
const shots = only ? STANDS.filter((s) => only.has(s.name)) : STANDS;

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.gz': 'application/gzip',
  '.woff2': 'font/woff2', '.geojson': 'application/json', '.webmanifest': 'application/manifest+json',
};
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  try {
    if (file.endsWith('/')) file = path.join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('nope');
  }
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});

const report = { label: LABEL, detail: DETAIL, season: SEASON, fire: FIRE, stands: shots, viewports: {} };
for (const vp of WANT_VP) {
  const page = await browser.newPage({ viewport: VIEWPORTS[vp], deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e)); console.log('pageerror', String(e).slice(0, 300)); });
  await page.addInitScript((d) => {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('chicago4d.settings') || '{}') ?? {}; } catch { /* fresh */ }
    localStorage.setItem('chicago4d.settings', JSON.stringify({ ...saved, detail: d }));
    localStorage.setItem('chicago4d.entered', '1');
  }, DETAIL);
  page.setDefaultTimeout(240000);
  await page.goto(`${base}/4d/walk/?year=1871`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 1500000 });
  await page.evaluate(() => {
    window.__chicago4d.welcome?.enter?.();
    for (const b of document.querySelectorAll('button')) {
      if (/got it|^\s*enter chicago\s*$/i.test(b.textContent ?? '')) b.click();
    }
  });
  await page.waitForTimeout(1500);
  // a held hour, so a before and an after stand in the same light (and the same vehicles are out)
  await page.evaluate((c) => { void window.__chicago4d.timeOfDay?.set?.(c, { transient: true }); }, CLOCK ?? '10:30');
  await page.waitForTimeout(1500);
  if (SEASON) await page.evaluate((s) => window.__chicago4d.season?.set?.(s), SEASON);
  if (FIRE) await page.evaluate((f) => window.__chicago4d.fire?.set?.(f), FIRE);
  await page.evaluate(() => {
    window.__chicago4d.setAnimationHold?.(true);
    const style = document.createElement('style');
    style.textContent = 'body > *:not(#view) { visibility: hidden !important; }';
    document.head.appendChild(style);
  });
  const rows = [];
  for (const t of shots) {
    await page.evaluate((s) => {
      const a = window.__chicago4d;
      if (s.walk) { a.setFly?.(false); a.walker.teleport(s.walk); return; }
      a.setFly?.(true);
      if (s.anchor) { a.walker.teleport(s.anchor); return; }
      if (s.fly) { a.walker.teleport(s.fly); return; }
      const [eye, target] = [s.eye, s.target];
      a.walker.teleport({ local_e: eye[0], local_n: eye[1], altitude_m: eye[2],
        yaw_deg: Math.atan2(target[0] - eye[0], target[1] - eye[1]) * 180 / Math.PI,
        pitch_deg: Math.atan2(target[2] - eye[2], Math.hypot(target[0] - eye[0], target[1] - eye[1])) * 180 / Math.PI });
    }, t);
    await page.waitForTimeout(6000);
    // T-4531: at the depot, wait (up to 40 s) for the waiting omnibus and hacks to be built with their teams
    if (t.name.startsWith('depot')) await page.waitForFunction(() => (window.__chicago4d.horseRailway?.snapshot?.().built ?? [])
      .filter((c) => c.id.startsWith('stand_central_depot') && c.horses === 2).length >= 4, null, { timeout: 40000, polling: 500 }).catch(() => {});
    await page.evaluate(() => window.__chicago4d.streetTrees?.settle?.());
    await page.waitForTimeout(800);
    const stats = await page.evaluate(() => {
      const api = window.__chicago4d;
      const st = api.streetTrees?.stats ?? {};
      const s = api.stats?.() ?? {};
      const cc = api.contextCity?.census ?? {};
      return { detail: api.detail, triangles: s.triangles, drawCalls: s.drawCalls,
        heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
        trees: { trees: st.trees, outer: st.outer ?? 0, triangles: st.triangles, drawCalls: st.drawCalls,
          canopy: st.canopy ? { drawCalls: st.canopy.drawCalls, triangles: st.canopy.triangles, built: st.canopy.built, pooled: st.canopy.pooled, bare: st.canopy.bare } : null,
          burnt: st.burnt },
        signs: cc.signs ?? null, farSigns: cc.farSigns ?? null,
        // T-4531: the depot's waiting omnibus and hacks as the layer built them
        stands: (api.horseRailway?.snapshot?.().built ?? []).filter((c) => c.id.startsWith('stand_central_depot'))
          .map((c) => ({ id: c.id, horses: c.horses, bridled: c.bridled, driver: c.driver ? { body: c.driver.body, lod: c.driver.lod } : null })) };
    });
    const file = path.join(OUT, `${t.name}-${DETAIL}-${vp}-${LABEL}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 240000 });
    if (PROBE) stats.probe = await page.evaluate(async (pts) => {
      const THREE = await import('three');
      const seen = window.__probeSeen;
      if (!seen) {
        window.__probeSeen = { scenes: new Set(), cams: new Set() };
        const sU = THREE.Scene.prototype.updateMatrixWorld, cU = THREE.PerspectiveCamera.prototype.updateMatrixWorld;
        THREE.Scene.prototype.updateMatrixWorld = function (f) { window.__probeSeen.scenes.add(this); return sU.call(this, f); };
        THREE.PerspectiveCamera.prototype.updateMatrixWorld = function (f) { window.__probeSeen.cams.add(this); return cU.call(this, f); };
        await new Promise((r) => setTimeout(r, 1500));
      }
      const S = window.__probeSeen;
      const scene = [...S.scenes].sort((a, b) => b.children.length - a.children.length)[0];
      const cam = [...S.cams].find((c) => Math.abs(c.fov - 62) < 1e-6 && c.far > 3000) ?? [...S.cams][0];
      if (!scene || !cam) return { error: 'no scene/camera seen', scenes: S.scenes.size, cams: S.cams.size };
      const ray = new THREE.Raycaster();
      const W = innerWidth, H = innerHeight;
      const chain = (o) => { const n = []; for (let q = o; q && n.length < 5; q = q.parent) n.push(q.name || q.type); return n.join(' < '); };
      return pts.map(([x, y]) => {
        ray.setFromCamera(new THREE.Vector2((x / W) * 2 - 1, -(y / H) * 2 + 1), cam);
        const hits = [];
        scene.traverseVisible((o) => { if (!o.raycast || o === scene) return; try { o.raycast(ray, hits); } catch { /* an instanced mesh whose matrices live on the GPU */ } });
        hits.sort((a, b) => a.distance - b.distance); hits.length = Math.min(hits.length, 4);
        return { px: [x, y], hits: hits.map((h) => { const m = Array.isArray(h.object.material) ? h.object.material[h.face?.materialIndex ?? 0] : h.object.material;
          return { obj: chain(h.object), mat: m?.name ?? m?.type, color: m?.color?.getHexString?.(), transparent: !!m?.transparent, depthWrite: m?.depthWrite,
            renderOrder: h.object.renderOrder, d: +h.distance.toFixed(2), e: +h.point.x.toFixed(2), y: +h.point.y.toFixed(2), n: +(-h.point.z).toFixed(2), inst: h.instanceId ?? null }; }) };
      });
    }, PROBE).catch((e) => ({ error: String(e) }));
    if (stats.probe) console.log(`${vp} ${t.name} probe ${JSON.stringify(stats.probe)}`);
    rows.push({ stand: t.name, file, ...stats });
    console.log(`${vp} ${t.name} [${stats.detail}]: tris ${stats.triangles} calls ${stats.drawCalls} heap ${stats.heapMB} trees ${JSON.stringify(stats.trees)} farSigns ${JSON.stringify(stats.farSigns)} ringSigns ${JSON.stringify(stats.signs)?.slice(0, 300)}`); if (errors.length) console.log("pageerrors so far:", errors.slice(0, 3));
  }
  report.viewports[vp] = { stands: rows, errors };
  if (errors.length) console.log(`${vp} pageerrors:`, errors.slice(0, 3));
  await page.close();
}
await writeFile(path.join(OUT, `report-${LABEL}-${DETAIL}${SEASON ? `-${SEASON}` : ''}${FIRE ? '-fire' : ''}.json`), JSON.stringify(report, null, 2));
await browser.close();
server.close();
