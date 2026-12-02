/**
 * railway_shots_1871.mjs — T-3944: the stands the 1871 railways are judged from (the Great
 * Central Depot from the owner's own stand by Michigan Avenue and Randolph, the yard's ladders,
 * the lake trestle, the Wells Street, Union and Michigan Southern yards). Adapted from
 * qa_birdseye_1871_t3885.mjs; a diagnostic, not a gate.
 *
 *   node tools/railway_shots_1871.mjs <site-root> <out-dir> [--label before|after]
 *        [--viewport desktop|mobile|both] [--detail full|balanced|light] [--stands a,b] [--fire 'YYYY-MM-DDTHH:MM']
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

const FLAGS = new Set(['--viewport', '--detail', '--stands', '--label', '--season', '--fire']);
const argv = process.argv.slice(2);
const positional = [];
const flags = {};
for (let i = 0; i < argv.length; i++) {
  if (FLAGS.has(argv[i])) { flags[argv[i]] = argv[++i]; continue; }
  positional.push(argv[i]);
}
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/railway-1871');
const LABEL = flags['--label'] ?? 'after';
const DETAIL = flags['--detail'] ?? 'full';
const SEASON = flags['--season'] ?? null;
const FIRE = flags['--fire'] ?? null;
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'desktop') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport'] ?? 'desktop'];
mkdirSync(OUT, { recursive: true });

// eye: [e, n, altitude]; target: [e, n, height]. Or a walk stand { local_e, local_n, yaw_deg, pitch_deg }.
const STANDS = [
  // The owner's stand, 2026-12-01: by Michigan Avenue and Randolph, looking NE (036) at the
  // Great Central Depot's train shed, the yard's water tank and the platforms.
  // T-3944 follow-up ("the tracks animate as I walk up to them"): two stands 30 m apart on the
  // Illinois Central's straight main south of the trestle, looking up the line.
  { name: 'straight-walk-a', walk: { local_e: 2170.46, local_n: -5185.6, yaw_deg: 350.3, pitch_deg: -2 } },
  { name: 'straight-walk-b', walk: { local_e: 2165.39, local_n: -5156.03, yaw_deg: 350.3, pitch_deg: -2 } },
  { name: 'great-central-owner', walk: { local_e: 1225, local_n: -245, yaw_deg: 36, pitch_deg: 3 } },
  // The 1863 stereograph's stand (Corlies, LC-DIG-stereo-1s01449): in the yard south of the shed, looking up the tracks.
  { name: 'great-central-stereo', walk: { local_e: 1262, local_n: -300, yaw_deg: 16, pitch_deg: 4 } },
  // The owner's second stand, 2026-12-01: on the Illinois Central's made ground east of the
  // Great Central yard, looking north up its lake edge (the elevator in the left distance).
  { name: 'ic-lake-edge-owner', walk: { local_e: 1538, local_n: -238, yaw_deg: 4, pitch_deg: -4 } },
  // The owner's third and fourth stands, 2026-12-01: on the North-Western's North Water Street
  // track by Kinzie and Dearborn looking west (where it ended at a wall), and by Kinzie and State
  // looking east under the State Street viaduct.
  { name: 'north-water-track-owner', walk: { local_e: 790, local_n: 196.4, yaw_deg: 266, pitch_deg: 2 } },
  { name: 'state-viaduct-owner', walk: { local_e: 790, local_n: 196.4, yaw_deg: 90, pitch_deg: 2 } },
  // The yard's ladders from above.
  { name: 'ic-yard-from-above', eye: [1180, -620, 140], target: [1320, -150, 0] },
  // The Illinois Central's trestle across the lake south of Twelfth Street.
  { name: 'ic-trestle', eye: [1650, -2650, 45], target: [1820, -3300, 0] },
  // The North-Western's Wells Street yard across the North Branch.
  { name: 'wells-street-yard', eye: [-260, 120, 70], target: [150, 200, 0] },
  // The Union Depot's yard on the West Side.
  { name: 'union-depot-yard', eye: [-30, -950, 60], target: [-110, -620, 0] },
  // The Michigan Southern's depot and freight tracks.
  { name: 'michigan-southern', eye: [470, -1500, 60], target: [380, -1180, 0] },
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
    // RAILWAY_JS_OVERRIDE=<file>: serve that railway.js in place of the site's, so a "before" of a
    // renderer change can be shot against the same published site as its "after".
    const body = await readFile(process.env.RAILWAY_JS_OVERRIDE && file.endsWith('/walk/js/railway.js')
      ? process.env.RAILWAY_JS_OVERRIDE : file);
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
  page.on('console', (m) => { if (m.type() === 'error' && /Shader Error|WebGLProgram/.test(m.text())) errors.push(m.text().slice(0, 400)); });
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
