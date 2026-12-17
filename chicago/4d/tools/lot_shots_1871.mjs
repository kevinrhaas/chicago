/**
 * lot_shots_1871.mjs — the fixed stands T-3895 judges the 1871 house lots from (fences,
 * front yards, back yards, outbuildings, gardens, alleys, the rigs standing in the yards).
 *
 *   node tools/lot_shots_1871.mjs <site-root> <out-dir> [--label before|after]
 *        [--viewport desktop|mobile|both] [--detail full|balanced|light] [--stands a,b]
 *        [--season summer|fall|winter|spring] [--fire 'YYYY-MM-DDTHH:MM']
 *
 * A diagnostic, not a gate. It serves a PUBLISHED mirror (tools/publish.sh writes site/4d),
 * opens 1871, holds the animation clock, hides the HUD and stands at the stands below. Each
 * stand is worked out from a context building's own record (data/context/1871.json), so a
 * before and an after are the same pose by construction: `street` stands on the roadway in
 * front of the house and looks back across its front yard at an angle; `yard` stands high
 * over its back yard; `back` stands in the alley behind it, over the back fence; `air` is a low oblique over its block. 1280x800 and 390x780 at device
 * scale 1. It prints the renderer's stats and the lots layer's own at every stand.
 */
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { mkdirSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

async function loadPlaywright() {
  let ns;
  try { ns = await import('playwright'); } catch {
    const root = execSync('npm root -g').toString().trim();
    ns = await import(path.join(root, 'playwright', 'index.js'));
  }
  return ns.chromium ? ns : ns.default;
}
const { chromium } = await loadPlaywright();

const FLAGS = new Set(['--viewport', '--detail', '--stands', '--label', '--season', '--fire', '--poses']);
const argv = process.argv.slice(2);
const positional = [];
const flags = {};
for (let i = 0; i < argv.length; i++) {
  if (FLAGS.has(argv[i])) { flags[argv[i]] = argv[++i]; continue; }
  positional.push(argv[i]);
}
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/lots-1871');
const LABEL = flags['--label'] ?? 'after';
const DETAIL = flags['--detail'] ?? 'full';
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'both') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport']];
mkdirSync(OUT, { recursive: true });

// Each stand names a context building and how to look at its lot.
const STANDS = [
  { name: 'west-side-street', building: 'context1871_24_51_1_18', kind: 'street' },
  { name: 'west-side-yards', building: 'context1871_24_51_1_18', kind: 'yard' },
  { name: 'north-side-street', building: 'context1871_core_0051_012_s_04', kind: 'street' },
  { name: 'north-side-air', building: 'context1871_core_0051_012_s_04', kind: 'air' },
  { name: 'south-side-street', building: 'context1871_core_0159_002_n_04', kind: 'street' },
  { name: 'south-side-yards', building: 'context1871_core_0064_018_n_04', kind: 'yard' },
  { name: 'bridgeport-street', building: 'context1871_31_32_0_17', kind: 'street' },
  { name: 'bridgeport-air', building: 'context1871_31_32_0_17', kind: 'air' },
  { name: 'milwaukee-ave-yards', building: 'context1871_core_0220_000_n_04', kind: 'yard' },
  // From the alley: the back yards as the next lot over sees them.
  { name: 'west-side-back', building: 'context1871_23_52_0_05', kind: 'back' },
  { name: 'north-side-back', building: 'context1871_core_0249_008_s_07', kind: 'back' },
  { name: 'south-side-back', building: 'context1871_core_0193_010_n_08', kind: 'back' },
  { name: 'bridgeport-back', building: 'context1871_31_32_0_17', kind: 'back' },
  // T-4007: a rear cottage, a summer kitchen, shanties among the West Division's houses and on the
  // Sands (a point on the beach, no building), a conservatory on a South Side mansion lot.
  { name: 'west-side-rear-cottage', building: 'context1871_curve_0014_r_336', kind: 'back' },
  { name: 'west-side-rear-cottage-yard', building: 'context1871_curve_0014_r_336', kind: 'yard' },
  { name: 'west-side-summer-kitchen', building: 'context1871_curve_0012_r_350', kind: 'yard' },
  { name: 'west-division-shanties', building: 'context1871_core_0176_035_s_r09', kind: 'yard' },
  { name: 'sands-shanties', at: { e: 1436, n: 792, bearing_deg: 270, depth_m: 4, width_m: 5, yard_m: 2 }, kind: 'yard' },
  { name: 'south-side-conservatory', building: 'context1871_core_0097_012_n_04', kind: 'yard' },
];
const only = flags['--stands'] ? new Set(flags['--stands'].split(',')) : null;
const shots = flags['--poses'] ? JSON.parse(flags['--poses']) : only ? STANDS.filter((s) => only.has(s.name)) : STANDS;

const city = JSON.parse(readFileSync(path.join(ROOT, '4d/data/context/1871.json'), 'utf8'));
const byId = new Map(city.buildings.map((b) => [b.id, b]));
const R = Math.PI / 180;
function pose(stand) {
  if (stand.pose) return stand.pose;   // --poses '[{"name":…,"pose":{local_e,local_n,altitude_m,yaw_deg,pitch_deg}}]'
  const b = stand.at ?? byId.get(stand.building);
  if (!b) throw new Error(`no building ${stand.building}`);
  const f = [Math.sin(b.bearing_deg * R), Math.cos(b.bearing_deg * R)];   // the way it faces
  const s = [f[1], -f[0]];                                                // its right hand
  const front = b.depth_m / 2 + (b.yard_m ?? 4);
  let eye, at;
  if (stand.kind === 'street') {
    eye = [b.e + f[0] * (front + 5) + s[0] * 16, b.n + f[1] * (front + 5) + s[1] * 16, 1.7];
    at = [b.e + f[0] * (front - 4), b.n + f[1] * (front - 4), 1.2];
  } else if (stand.kind === 'back') {
    eye = [b.e - f[0] * (b.depth_m / 2 + 15) + s[0] * 7, b.n - f[1] * (b.depth_m / 2 + 15) + s[1] * 7, 3.2];
    at = [b.e - f[0] * (b.depth_m / 2 + 3), b.n - f[1] * (b.depth_m / 2 + 3), 0.6];
  } else if (stand.kind === 'yard') {
    eye = [b.e - f[0] * (b.depth_m / 2 + 4) + s[0] * 26, b.n - f[1] * (b.depth_m / 2 + 4) + s[1] * 26, 14];
    at = [b.e - f[0] * (b.depth_m / 2 + 10), b.n - f[1] * (b.depth_m / 2 + 10), 0];
  } else {
    eye = [b.e + f[0] * 40 + s[0] * 45, b.n + f[1] * 40 + s[1] * 45, 45];
    at = [b.e - f[0] * 12, b.n - f[1] * 12, 0];
  }
  const yaw = Math.atan2(at[0] - eye[0], at[1] - eye[1]) / R;
  const pitch = Math.atan2(at[2] - eye[2], Math.hypot(at[0] - eye[0], at[1] - eye[1])) / R;
  return { local_e: +eye[0].toFixed(2), local_n: +eye[1].toFixed(2), altitude_m: eye[2], yaw_deg: +yaw.toFixed(1), pitch_deg: +pitch.toFixed(1) };
}

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.gz': 'application/gzip',
  '.geojson': 'application/json', '.webmanifest': 'application/manifest+json',
};
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  try {
    if (file.endsWith('/')) file = path.join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end('nope'); }
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});

const report = { label: LABEL, detail: DETAIL, season: flags['--season'] ?? null, stands: shots.map((s) => ({ ...s, pose: pose(s) })), viewports: {} };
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
  if (flags['--season']) await page.evaluate((s) => window.__chicago4d.season.set(s), flags['--season']);
  if (flags['--fire']) await page.evaluate((t) => window.__chicago4d.fire?.set?.(t), flags['--fire']);
  await page.evaluate(() => {
    window.__chicago4d.setAnimationHold?.(true);
    const style = document.createElement('style');
    style.textContent = 'body > *:not(#view) { visibility: hidden !important; }';
    document.head.appendChild(style);
  });
  const rows = [];
  for (const t of shots) {
    const p = pose(t);
    await page.evaluate((s) => { const api = window.__chicago4d; api.setFly?.(true); api.walker.teleport(s); }, p);
    await page.waitForTimeout(5000);
    // the held clock loads nothing near a new stand: step it so its parked rigs and teams come in
    await page.evaluate(async () => { const a = window.__chicago4d; for (let i = 0; i < 30; i++) { a.step?.(); await new Promise(r => setTimeout(r, 250)); } });
    const stats = await page.evaluate(() => {
      const api = window.__chicago4d;
      const s = api.stats?.() ?? {};
      return { detail: api.detail, triangles: s.triangles, drawCalls: s.drawCalls, lots: api.lots1871?.stats ?? null };
    });
    const file = path.join(OUT, `${t.name}-${vp}-${LABEL}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 240000 });
    rows.push({ stand: t.name, file, ...stats });
    console.log(`${vp} ${t.name} [${stats.detail}]: tris ${stats.triangles} calls ${stats.drawCalls} lots ${JSON.stringify(stats.lots)}`);
  }
  report.viewports[vp] = { stands: rows, errors };
  if (errors.length) console.log(`${vp} pageerrors:`, errors.slice(0, 3));
  await page.close();
}
await writeFile(path.join(OUT, `report-${LABEL}-${DETAIL}.json`), JSON.stringify(report, null, 2));
await browser.close();
server.close();
