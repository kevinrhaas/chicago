/**
 * shots.mjs — T-4195: the notable houses of 1871 (Clarke, Bellinger, McCagg, W. B. Ogden) at a
 * walker's eye, for the ticket's before and after pictures. Adapted from
 * tools/landmark_detail_shots_1871.mjs (T-3949), which it keeps whole but for its stands. One browser at a time (run it under the 1871 heavy lock).
 *
 *   node docs/RESEARCH/houses-1871-4195/shots.mjs <site-root> <out-dir> [--label before|after]
 *        [--viewport desktop|mobile|both] [--detail full|balanced|light] [--stands a,b]
 *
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
const OUT = path.resolve(positional[1] ?? '/tmp/birdseye-1871');
const LABEL = flags['--label'] ?? 'after';
const DETAIL = flags['--detail'] ?? 'full';
const SEASON = flags['--season'] ?? null;
const FIRE = flags['--fire'] ?? null;
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'both') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport']];
mkdirSync(OUT, { recursive: true });

// T-4195: the notable houses, each from the street a walker would see it from.
const STANDS = [
  { name: 'clarke', walk: { local_e: 1124.0, local_n: -3048.0, yaw_deg: 52.0, pitch_deg: 7 } },
  { name: 'bellinger', walk: { local_e: -150.5, local_n: 3782.0, yaw_deg: 134.0, pitch_deg: 6 } },
  { name: 'mccagg', walk: { local_e: 574.0, local_n: 1436.0, yaw_deg: 298.0, pitch_deg: 7 } },
  { name: 'wb-ogden', walk: { local_e: 1052.0, local_n: 822.0, yaw_deg: 229.0, pitch_deg: 7 } },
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
    const file = path.join(OUT, `${LABEL}_${t.name}${vp === 'mobile' ? '_phone' : ''}${FIRE ? '_fire' : ''}.png`);
    await page.screenshot({ path: file, type: 'png', timeout: 240000 });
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
