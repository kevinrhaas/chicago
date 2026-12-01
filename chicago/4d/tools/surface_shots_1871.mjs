/**
 * surface_shots_1871.mjs — the fixed stands T-3951 judges the 1871 surfaces from: the
 * walls, roofs, pavements and walks of the generic city and the named buildings, close at a
 * walker's eye and at mid distance from the air (a copy of street_dress_shots_1871.mjs).
 *
 *   node tools/surface_shots_1871.mjs <site-root> <out-dir> [--label before|after]
 *        [--viewport desktop|mobile|both] [--detail full|balanced|light] [--stands a,b]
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

const FLAGS = new Set(['--viewport', '--detail', '--stands', '--label']);
const argv = process.argv.slice(2);
const positional = [];
const flags = {};
for (let i = 0; i < argv.length; i++) {
  if (FLAGS.has(argv[i])) { flags[argv[i]] = argv[++i]; continue; }
  positional.push(argv[i]);
}
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/surfaces-1871');
const LABEL = flags['--label'] ?? 'after';
const DETAIL = flags['--detail'] ?? 'full';
const WAIT_MS = Number(process.env.SHOT_WAIT_MS ?? 5000);
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'both') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport']];
mkdirSync(OUT, { recursive: true });

// Each stand: a surface study (T-3951). Close stands at a walker's eye on the walks and
// roadways; mid stands in free flight some 25-40 m up, looking down a street.
const STANDS = [
  // The owner's view of the Illinois Central depot yard, 2026-12-01 (Michigan and Randolph, NE).
  { name: 'ic-depot-yard', local_e: 1119, local_n: -262, yaw_deg: 36, pitch_deg: 2 },
  // (and inside the yard, by the train shed, the water tank and the platforms)
  { name: 'ic-depot-shed', local_e: 1162, local_n: -262, yaw_deg: 36, pitch_deg: 2 },
  // The owner's lake edge east of the depot yard (looking north along the shore), and his two
  // views of the road surface's near band, each with a second shot a few steps further on.
  { name: 'lake-edge', local_e: 1561, local_n: -235, yaw_deg: 8, pitch_deg: -7 },
  // (Michigan Avenue's north end, looking west along the Rush Street bridge approach)
  { name: 'michigan-n-south-water', local_e: 1124, local_n: 154.4, yaw_deg: 273, pitch_deg: -6 },
  { name: 'michigan-n-south-water-b', local_e: 1116, local_n: 154.8, yaw_deg: 273, pitch_deg: -6 },
  { name: 'south-water-street', local_e: 600, local_n: 8, yaw_deg: 92, pitch_deg: -5 },
  { name: 'south-water-street-b', local_e: 606, local_n: 7.8, yaw_deg: 92, pitch_deg: -5 },
  // The owner's North Side views of 2026-12-01: Clark Street's horse-car track south of Kinzie
  // (looking up the street, and back to the bridge), and the walk at State and Kinzie.
  { name: 'clark-n-kinzie', local_e: 581, local_n: 190, yaw_deg: 335, pitch_deg: -4 },
  { name: 'clark-n-kinzie-b', local_e: 579, local_n: 197, yaw_deg: 335, pitch_deg: -4 },
  { name: 'clark-bridge-approach', local_e: 575, local_n: 140, yaw_deg: 180, pitch_deg: -4 },
  { name: 'state-kinzie-walk', local_e: 833, local_n: 252, yaw_deg: 3, pitch_deg: -14 },
  // West Washington Street at Canal, looking east to the river, and down Washington from west
  // of Canal over the tunnel's west approach cut (its portal at about e -158).
  { name: 'washington-canal', local_e: -140, local_n: -389, yaw_deg: 70, pitch_deg: -6 },
  { name: 'washington-cut', local_e: -300, local_n: -392, yaw_deg: 90, pitch_deg: -6 },
  { name: 'lake-street-walk', local_e: 592, local_n: -105.5, yaw_deg: 90, pitch_deg: -6 },
  { name: 'lake-street-front', local_e: 610, local_n: -104.5, yaw_deg: 20, pitch_deg: 4 },
  { name: 'state-madison', local_e: 900, local_n: -532.4, yaw_deg: 0, pitch_deg: -3 },
  { name: 'court-house-square', local_e: 592, local_n: -330, yaw_deg: 270, pitch_deg: 2 },
  { name: 'dekoven-street', local_e: -318, local_n: -1966, yaw_deg: 355, pitch_deg: -3 },
  { name: 'north-residential', local_e: -772, local_n: 1062, yaw_deg: 90, pitch_deg: -3 },
  { name: 'west-working', local_e: -2435, local_n: -558, yaw_deg: 90, pitch_deg: -3 },
  { name: 'mid-state-street', local_e: 862, local_n: -640, yaw_deg: 0, pitch_deg: -14, altitude_m: 30 },
  { name: 'mid-west-side', local_e: -420, local_n: -2040, yaw_deg: 20, pitch_deg: -16, altitude_m: 35 },
  { name: 'mid-north-side', local_e: -700, local_n: 980, yaw_deg: 60, pitch_deg: -14, altitude_m: 30 },
];
const only = flags['--stands'] ? new Set(flags['--stands'].split(',')) : null;
const shots = only ? STANDS.filter((s) => only.has(s.name)) : STANDS;

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.gz': 'application/gzip',
  '.geojson': 'application/json', '.webmanifest': 'application/manifest+json',
};
// OVERLAY="4d/js/landmarks.js=/abs/file,4d/data/textures/x/=/abs/dir/" serves those paths from
// the working tree over the mirror, to look at a renderer change without publishing.
const OVERLAY = (process.env.OVERLAY ?? '').split(',').filter(Boolean).map((p) => p.split('='));
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  const rel = decodeURIComponent(url.pathname).replace(/^\//, '');
  for (const [from, to] of OVERLAY) if (rel === from || (from.endsWith('/') && rel.startsWith(from))) file = from.endsWith('/') ? path.join(to, rel.slice(from.length)) : to;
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

const report = { label: LABEL, detail: DETAIL, stands: shots, viewports: {} };
for (const vp of WANT_VP) {
  const page = await browser.newPage({ viewport: VIEWPORTS[vp], deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (/WebGLProgram|Shader Error|shader|GL_INVALID/i.test(m.text())) errors.push(`console ${m.type()}: ${m.text().slice(0, 600)}`); });
  await page.addInitScript((d) => {
    // The Sharpness choice lives in the stored settings (main.js readDetailPreference).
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
  await page.evaluate(() => {
    window.__chicago4d.setAnimationHold?.(true);
    const style = document.createElement('style');
    style.textContent = 'body > *:not(#view) { visibility: hidden !important; }';
    document.head.appendChild(style);
  });
  const rows = [];
  for (const t of shots) {
    await page.evaluate((s) => {
      const api = window.__chicago4d;
      api.setFly?.(!!s.altitude_m);
      api.walker.teleport(s);
    }, t);
    await page.waitForTimeout(WAIT_MS);
    const stats = await page.evaluate(() => {
      const api = window.__chicago4d;
            const s = api.stats?.() ?? {};
      return { detail: api.detail, triangles: s.triangles, drawCalls: s.drawCalls, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null };
    });
    const file = path.join(OUT, `${t.name}-${vp}-${LABEL}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 240000 });
    rows.push({ stand: t.name, file, ...stats });
    console.log(`${vp} ${t.name} [${stats.detail}]: tris ${stats.triangles} calls ${stats.drawCalls}`);
  }
  report.viewports[vp] = { stands: rows, errors };
  if (errors.length) console.log(`${vp} pageerrors:`, errors.slice(0, 3));
  await page.close();
}
await writeFile(path.join(OUT, `report-${LABEL}-${DETAIL}.json`), JSON.stringify(report, null, 2));
await browser.close();
server.close();
