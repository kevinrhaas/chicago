/**
 * river_front_shots_1871.mjs — T-3947: the stands the 1871 river front is judged from (the
 * swing bridges, the warehouses' river backs, the quays, the freight houses, the lumber yards),
 * adapted from qa_birdseye_1871_t3885.mjs. A diagnostic, not a gate: it serves a PUBLISHED
 * mirror, opens the 1871 scene, holds the clock, hides the HUD and stands at the fixed stands
 * below, so a before and an after are the same pose by construction.
 *
 *   node tools/river_front_shots_1871.mjs <site-root> <out-dir> [--label before|after]
 *        [--viewport desktop|mobile|both] [--detail full|balanced|light] [--stands a,b]
 *        [--season summer|winter|...] [--fire 'YYYY-MM-DDTHH:MM']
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

const FLAGS = new Set(['--viewport', '--detail', '--stands', '--label', '--season', '--fire', '--probe']);
const argv = process.argv.slice(2);
const positional = [];
const flags = {};
for (let i = 0; i < argv.length; i++) {
  if (FLAGS.has(argv[i])) { flags[argv[i]] = argv[++i]; continue; }
  positional.push(argv[i]);
}
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/river-front-1871');
const LABEL = flags['--label'] ?? 'after';
const DETAIL = flags['--detail'] ?? 'full';
const SEASON = flags['--season'] ?? null;
const FIRE = flags['--fire'] ?? null;
// --probe 'x,y;x,y': after each shot, name what the screen pixels show (a raycast into the
// drawn scene), to identify an unexplained mark without guessing from its colour.
const PROBE = flags['--probe'] ? flags['--probe'].split(';').map((p) => p.split(',').map(Number)) : null;
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'both') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport']];
mkdirSync(OUT, { recursive: true });

// eye: [e, n, altitude]; target: [e, n, height]. Or a walk stand { local_e, local_n, yaw_deg, pitch_deg }.
const STANDS = [
  // Near Carbutt's No. 53 "Clark Street Bridge": the south approach, a little west and above.
  { name: 'clark-bridge', eye: [560, -6, 9], target: [585, 100, 5] },
  // Rush Street's bridge from over the water south-west of it (Carbutt's No. 188 looks out from it).
  { name: 'rush-bridge', eye: [965, 168, 14], target: [1054, 215, 6] },
  // Lake Street's bridge from the South Branch's east bank, looking north-west.
  { name: 'lake-bridge', eye: [40, -190, 18], target: [-36, -110, 4] },
  // The main stem's river front, South Water Street's backs, from over the river.
  { name: 'river-front-aerial', eye: [720, -120, 120], target: [420, 70, 0] },
  // A quay on the main stem's south bank west of Clark Street, at a walker's eye along the water.
  { name: 'south-water-quay', walk: { local_e: 470, local_n: 24, yaw_deg: 75, pitch_deg: 2 } },
  // The railways' freight houses at the river's mouth.
  { name: 'river-mouth-freight', eye: [1250, -120, 90], target: [1390, 30, 0] },
  // The Fort Wayne freight house on the South Branch's west bank, from over the river.
  { name: 'fort-wayne-freight', eye: [45, -620, 45], target: [-85, -680, 0] },
  // The Michigan Southern's freight houses on Sherman Street.
  { name: 'michigan-southern-freight', eye: [520, -1330, 70], target: [400, -1450, 0] },
  // The lumber district's slips and yards on the South Branch.
  { name: 'lumber-district', eye: [-880, -3940, 110], target: [-1300, -4140, 0] },
  // The owner's view (2026-12-01, "and more jagged lines"): on the dock at Michigan Avenue by
  // the Rush Street bridge, looking west along the main river.
  { name: 'michigan-quay-west', walk: { local_e: 1140, local_n: 157, yaw_deg: 273, pitch_deg: -12 } },
  // The owner's two views of 2026-12-01 ("this whole area facing the river seems desolate"):
  // on the wharf near South Water Street and Wabash Avenue, looking ESE and along the bend.
  { name: 'wabash-wharf-ese', walk: { local_e: 925, local_n: 62, yaw_deg: 114, pitch_deg: 0 } },
  { name: 'wabash-wharf-bend', walk: { local_e: 905, local_n: 52, yaw_deg: 50, pitch_deg: -8 } },
  // South Water Street wide, from the State Street bridge (east and west) and the Rush Street bridge.
  { name: 'south-water-from-state-east', eye: [826, 40, 12], target: [1000, 10, 3] },
  { name: 'south-water-from-state-west', eye: [826, 30, 12], target: [650, 2, 3] },
  { name: 'south-water-from-rush', eye: [1040, 190, 14], target: [900, 40, 3] },
  // The owner's "flashy jagged edge along the bridge": Clark Street's north approach, south of Kinzie.
  { name: 'clark-north-edge', walk: { local_e: 567, local_n: 104, yaw_deg: 334, pitch_deg: -14 } },
  // A street's end at the river: Wabash Avenue's, where a quay bay was laid over the street.
  { name: 'wabash-street-end', walk: { local_e: 950, local_n: 38, yaw_deg: 335, pitch_deg: -8 } },
  // A South Branch lumber yard at Van Buren Street.
  { name: 'lumber-yard-south-branch', eye: [80, -980, 50], target: [-22, -1048, 0] },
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
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((d) => {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('chicago4d.settings') || '{}') ?? {}; } catch { /* fresh */ }
    localStorage.setItem('chicago4d.settings', JSON.stringify({ ...saved, detail: d }));
    localStorage.setItem('chicago4d.entered', '1');
  }, DETAIL);
  page.setDefaultTimeout(240000);
  await page.goto(`${base}/4d/walk/?year=1871`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 600000 });
  await page.evaluate(() => {
    window.__chicago4d.welcome?.enter?.();
    for (const b of document.querySelectorAll('button')) {
      if (/got it|^\s*enter chicago\s*$/i.test(b.textContent ?? '')) b.click();
    }
  });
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
      const [eye, target] = [s.eye, s.target];
      a.walker.teleport({ local_e: eye[0], local_n: eye[1], altitude_m: eye[2],
        yaw_deg: Math.atan2(target[0] - eye[0], target[1] - eye[1]) * 180 / Math.PI,
        pitch_deg: Math.atan2(target[2] - eye[2], Math.hypot(target[0] - eye[0], target[1] - eye[1])) * 180 / Math.PI });
    }, t);
    await page.waitForTimeout(6000);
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
        signs: cc.signs ?? null, farSigns: cc.farSigns ?? null };
    });
    const file = path.join(OUT, `${t.name}-${vp}-${LABEL}.jpg`);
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
