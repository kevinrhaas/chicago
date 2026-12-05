/**
 * qa_birdseye_1871_t3885.mjs — T-3885: the stands the 1871 outer street trees and the
 * downtown directory signs are judged from: Davis's and the city's own views from above,
 * the North and West Sides' house streets at a walker's eye, and the business streets
 * outside the stops' detail rings where the signs are new. Prints the renderer's draws and
 * triangles and the trees' and signs' own census at each stand; one browser at a time.
 *
 *   node tools/qa_birdseye_1871_t3885.mjs <site-root> <out-dir> [--label before|after]
 *        [--viewport desktop|mobile|both] [--detail full|balanced|light] [--stands a,b]
 *        [--season summer|winter|...] [--fire 'YYYY-MM-DDTHH:MM']
 *
 * (Adapted from street_dress_shots_1871.mjs — the fixed stands T-3805 judges the 1871 street furniture
 * round the jaunt stops from (fire-alarm boxes, hydrants, the Lake Street telegraph poles,
 * the goods on the walks, the barbers' poles and the tobacconists' figures).
 *
 *   node tools/street_dress_shots_1871.mjs <site-root> <out-dir> [--label before|after]
 *        [--viewport desktop|mobile|both] [--detail full|balanced|light] [--stands a,b]
 *        [--before-from DIR]
 *
 * `--before-from DIR` serves DIR/street-furniture.js and DIR/1871.json (the base branch's
 * renderer and data file, from `git show`) in place of the published ones, so a BEFORE
 * frame can be shot from the same published mirror as the AFTER one.
 *
 * A diagnostic, not a gate. It serves a PUBLISHED mirror (`tools/publish.sh` writes
 * site/4d), opens the 1871 scene, holds the animation clock and hides the HUD the way
 * critic_shots.mjs does, and stands at the ten stands below, each a jaunt stop's own
 * anchor or a walk-level stand beside it, so a before and an after are the same pose by
 * construction. 1280x800 and 390x780 at device scale 1. It prints the renderer's own
 * stats and the street-furniture layer's at every stand, which is the cost a review
 * compares.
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
const OUT = path.resolve(positional[1] ?? '/tmp/lakefront-1871');
const LABEL = flags['--label'] ?? 'after';
const DETAIL = flags['--detail'] ?? 'full';
const SEASON = flags['--season'] ?? null;
const FIRE = flags['--fire'] ?? null;
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'both') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport']];
mkdirSync(OUT, { recursive: true });

// eye: [e, n, altitude]; target: [e, n, height]. Or a walk stand { local_e, local_n, yaw_deg, pitch_deg }.
const STANDS = [
  // Davis (Harper's Weekly, 21 Oct 1871): from over the lake, looking west across Lake Park,
  // the ball ground (key 3), the Great Central Depot (2) and the Drake Block (25).
  { name: 'davis-lake-park', eye: [1750, -420, 300], target: [1000, -280, 0] },
  // Ruger 1868: from the north-east over the harbour, looking south-west down Michigan Avenue.
  { name: 'ruger-michigan', eye: [1650, 250, 330], target: [1000, -700, 0] },
  // Flint 1872 / Davis closer: the ball ground, Dearborn Park and the Wabash churches.
  { name: 'ball-ground-dearborn-park', eye: [1420, -330, 140], target: [1000, -330, 0] },
  // South along the lagoon to Terrace Row and Park Row.
  { name: 'lake-park-south', eye: [1500, -700, 220], target: [1000, -1300, 0] },
  // The Illinois Central on its breakwater, and its yard north of the ball ground.
  { name: 'ic-breakwater-close', eye: [1380, -760, 45], target: [1300, -450, 0] },
  { name: 'ic-yard-close', eye: [1480, -380, 90], target: [1280, -120, 0] },
  // Davis key 1 and 38: the river's mouth from over the lake, the Central elevators, the
  // depot's slips and the piers either side of the harbour's entrance.
  { name: 'davis-river-mouth', eye: [2150, 300, 300], target: [1400, 80, 0] },
  { name: 'river-mouth-south', eye: [1900, -250, 160], target: [1450, 120, 0] },
  { name: 'river-mouth-close', eye: [1720, 40, 70], target: [1420, 130, 0] },
  { name: 'north-pier-close', eye: [1800, 330, 90], target: [1600, 160, 0] },
  { name: 'slips-top', eye: [1560, -20, 330], target: [1560, 60, 0] },
  { name: 'outer-slip-south', eye: [1830, -480, 110], target: [1640, -180, 0] },
  // Dearborn Park at a walker's eye from Michigan Avenue.
  { name: 'dearborn-park-walk', walk: { local_e: 1085, local_n: -300, yaw_deg: 270, pitch_deg: 3 } },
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
