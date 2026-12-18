/**
 * animals_shots_1871.mjs — T-3553 P11: the 1871 town's animals (from outskirts_shots_1871.mjs),
 * copied from court_house_square_shots_1871.mjs (the same serve, clock hold and HUD hide).
 * A diagnostic, not a gate: it serves a PUBLISHED mirror, opens the 1871 scene, holds the clock,
 * hides the HUD and stands at the fixed stands below, so a before and an after are the same pose.
 *
 *   node tools/animals_shots_1871.mjs <site-root> <out-dir> [--label before|after]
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

const FLAGS = new Set(['--viewport', '--detail', '--stands', '--label', '--season', '--fire', '--probe', '--pair']);
const argv = process.argv.slice(2);
const positional = [];
const flags = {};
for (let i = 0; i < argv.length; i++) {
  if (FLAGS.has(argv[i])) { flags[argv[i]] = argv[++i]; continue; }
  positional.push(argv[i]);
}
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/animals-1871');
const LABEL = flags['--label'] ?? 'after';
const DETAIL = flags['--detail'] ?? 'full';
const SEASON = flags['--season'] ?? null;
const FIRE = flags['--fire'] ?? null;
// --pair 1: at each stand, a shot with the animals' layer hidden (labelled before) and one with it
// shown (after), from the same load and camera: the before of a stand added after the change.
const PAIR = flags['--pair'] === '1';
// --probe 'x,y;x,y': after each shot, name what the screen pixels show (a raycast into the
// drawn scene), to identify an unexplained mark without guessing from its colour.
const PROBE = flags['--probe'] ? flags['--probe'].split(';').map((p) => p.split(',').map(Number)) : null;
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'both') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport']];
mkdirSync(OUT, { recursive: true });

// eye: [e, n, altitude]; target: [e, n, height]. Or a walk stand { local_e, local_n, yaw_deg, pitch_deg }.
const STANDS = [
  // A West Division block north of DeKoven Street with a cow shed, a pig pen and hen coops.
  { name: 'west-block-sheds', eye: [-376, -1818, 15], target: [-398, -1843, 0], hour: '11:00' },
  // The same block from the alley, low.
  { name: 'west-block-alley', eye: [-394, -1850, 3.2], target: [-401, -1842, 0.5], hour: '11:00' },
  // The O'Leary yard and barn on DeKoven Street, at the Last Sunday stop's hour (17:45).
  { name: 'oleary-barn', eye: [-306, -1938, 8.5], target: [-319, -1935, 0.5], hour: '17:45' },
  // The O'Leary barn at nine, when the fire jaunt's first stop stands before it.
  { name: 'oleary-barn-fire', eye: [-313, -1950, 3], target: [-319, -1930, 2], hour: '21:00' },
  // The same block from over the alley, looking into the yards: the cow by its shed, a cat, the pig pen, a coop's hens.
  { name: 'west-block-yards', eye: [-386, -1858, 9], target: [-398, -1843, 0], hour: '11:00' },
  // The O'Leary yard from above Dalton's cottage, by day: the herd between the cottage and the barn.
  { name: 'oleary-yard', eye: [-309, -1953, 15], target: [-319.5, -1937, 0.5], hour: '11:00' },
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
  // a shader that does not compile is a console error, not a page error: the rig's patch is checked here
  page.on('console', (m) => { if (m.type() === 'error' && /shader|WebGLProgram|town animals/i.test(m.text())) { errors.push(m.text()); console.log('console', m.text().slice(0, 600)); } });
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
    if (t.hour) await page.evaluate((h) => window.__chicago4d.timeOfDay?.set?.(h, { date: '1871-10-08', transient: true }), t.hour);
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
        signs: cc.signs ?? null, farSigns: cc.farSigns ?? null, animals: api.townAnimals?.stats ?? null };
    });
    const file = path.join(OUT, `${t.name}-${vp}-${LABEL}.jpg`);
    if (PAIR) {
      await page.evaluate(() => { const g = window.__chicago4d.townAnimals?.group; if (g) g.visible = false; });
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(OUT, `${t.name}-${vp}-before.jpg`), type: 'jpeg', quality: 86, timeout: 240000 });
      await page.evaluate(() => { const g = window.__chicago4d.townAnimals?.group; if (g) g.visible = true; });
      await page.waitForTimeout(800);
    }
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
    console.log(`${vp} ${t.name} [${stats.detail}]: tris ${stats.triangles} calls ${stats.drawCalls} heap ${stats.heapMB} animals ${JSON.stringify(stats.animals)}`); if (errors.length) console.log("pageerrors so far:", errors.slice(0, 3));
  }
  report.viewports[vp] = { stands: rows, errors };
  if (errors.length) console.log(`${vp} pageerrors:`, errors.slice(0, 3));
  await page.close();
}
await writeFile(path.join(OUT, `report-${LABEL}-${DETAIL}${SEASON ? `-${SEASON}` : ''}${FIRE ? '-fire' : ''}.json`), JSON.stringify(report, null, 2));
await browser.close();
server.close();
