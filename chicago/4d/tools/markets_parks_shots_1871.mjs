/**
 * markets_parks_shots_1871.mjs — T-4194: the 1871 markets, cemeteries, skating hall and shipyards (from outskirts_shots_1871.mjs),
 * copied from court_house_square_shots_1871.mjs (the same serve, clock hold and HUD hide).
 * A diagnostic, not a gate: it serves a PUBLISHED mirror, opens the 1871 scene, holds the clock,
 * hides the HUD and stands at the fixed stands below, so a before and an after are the same pose.
 *
 *   node tools/markets_parks_shots_1871.mjs <site-root> <out-dir> [--label before|after]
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
const OUT = path.resolve(positional[1] ?? '/tmp/markets-parks-1871');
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
  // M1/M2: the Haymarket, looking west along Randolph Street from over Desplaines Street.
  { name: 'haymarket-east', eye: [-470, -272, 30], target: [-640, -251, 4] },
  // M2 (T-4194 hay): the farmers' wagons and their loads, west along the Haymarket from among
  // the rows (within the wagons' 40 m reach), and one wagon of the north row close to.
  { name: 'haymarket-wagons', eye: [-628, -262, 6], target: [-690, -248, 1.5] },
  { name: 'haymarket-wagon-close', eye: [-704, -253, 3.2], target: [-716, -244.2, 1.6] },
  { name: 'haymarket-scales', eye: [-617, -259, 3.6], target: [-631, -245, 1.2] },
  // M1: the West Market Hall in the middle of the widened street, from its north-east.
  { name: 'west-market-hall', eye: [-522, -230, 14], target: [-560, -251, 6] },
  // M2: the widened street from above, Desplaines to Halsted.
  { name: 'haymarket-top', eye: [-655, -430, 170], target: [-655, -251, 0] },
  // M3: the Couch tomb among the old City Cemetery's graves.
  { name: 'couch-tomb', eye: [578, 2912, 9], target: [549, 2933, 3] },
  // M3: the Couch tomb's front, its name on the attic block (T-4194, the lettering).
  { name: 'couch-tomb-front', eye: [552, 2948, 3.4], target: [549.2, 2936, 3.2] },
  // M3: the Catholic Cemetery, Schiller Street to North Avenue, Dearborn Street to the lake.
  { name: 'catholic-cemetery', eye: [600, 2230, 110], target: [760, 2520, 0] },
  // M3 (graves worker): the Catholic Cemetery's patch of graves close to, from over the Dearborn Street walk and at eye height.
  { name: 'catholic-graves', eye: [676, 2450, 8], target: [703, 2484, 0] },
  { name: 'catholic-graves-low', eye: [684, 2466, 1.7], target: [706, 2486, 0.5] },
  // M5: Washington Skating Park Hall, W. Randolph at the south-east corner of Sheldon.
  { name: 'skating-hall', eye: [-1960, -335, 32], target: [-2012, -290, 4] },
  // M6: E. M. Doolittle's dry dock on Charles Street, the South Branch's west bank.
  { name: 'doolittle-dock', eye: [175, -1300, 60], target: [55, -1235, 0] },
  // M6: Miller Bros.' yard on the North Branch at North Halsted Street.
  { name: 'miller-yard', eye: [-700, 1150, 75], target: [-815, 1265, 0] },
  // T-4193 round 3 (the I5 academies): the Prairie Avenue Seminary on Prairie Avenue south of
  // Sixteenth Street, from the avenue's south-west; the Christian Brothers' academy at the north-west
  // corner of Van Buren Street and Fourth Avenue, from across the crossing; the Academy of the Holy
  // Name on Huron Street west of State, from the street's south-west.
  { name: 'prairie-seminary', eye: [1400.6, -3012.3, 3.3], target: [1416.6, -2977.3, 5] },
  { name: 'christian-brothers', eye: [681.3, -1121.7, 12.3], target: [655.1, -1076.7, 8] },
  { name: 'holy-name-academy', eye: [703.3, 881.7, 8.3], target: [727.6, 914.0, 4] },
  // T-4194 round 4 (M4): Ogden's Grove on Clybourn Avenue at Willow Street, from over Clybourn
  // Avenue south-west of it, and down Clybourn Avenue's grove front from the Willow Street corner.
  { name: 'ogdens-grove', eye: [-1238.3, 2858.7, 42], target: [-1162.4, 2951.6, 2] },
  { name: 'ogdens-grove-street', eye: [-1247.3, 2981.7, 1.7], target: [-1178.4, 2930.3, 4] },
  // T-4196 round 4 (V3): Conley's Patch, Monroe to Quincy Street between Wells and Market Streets,
  // from over Wells Street at Monroe and down Franklin Street from Monroe at eye height.
  { name: 'conleys-patch', eye: [383.3, -637.7, 46], target: [203.6, -793.4, 3] },
  { name: 'conleys-patch-street', eye: [218.3, -688.6, 1.7], target: [217.4, -800.2, 4] },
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
    // T-4194 hay: the parked wagons and their teams load only once the eye is within reach; wait them in.
    await page.waitForFunction(() => (window.__chicago4d.parkedTransport?.pending ?? 0) === 0, null, { timeout: 120000 }).catch(() => {});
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
