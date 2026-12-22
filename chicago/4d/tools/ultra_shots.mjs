/**
 * ultra_shots.mjs — T-4174: the same stand drawn at Full and at Ultra (renderers/web/js/ultra.js).
 * A diagnostic, not a gate: it serves a tree, opens a year at Full, holds the clock, hides the
 * HUD, and at each stand takes Full, then Ultra, then (with --zero) Ultra with both of its
 * effects at zero, which has to read as Full does: Ultra's own frame changes nothing by itself.
 *
 *   node tools/ultra_shots.mjs <root> <out-dir> --year 1904 [--page /renderers/web/index.html]
 *        [--viewport desktop|mobile] [--stands name,name] [--zero] [--label after]
 *
 * T-4507: use --stands kimball-front,glessner-front to compare Prairie Avenue.
 * Take a second set with --prairie-before --label before to keep the old Ultra sun and glass.
 * --dev origin/dev takes Full alone, with this branch's renderer files as that ref has them.
 * <root> is chicago/4d (the source tree, --page /renderers/web/index.html) or a published site
 * (--page /4d/walk/). Prints each pair's mean difference, and the Ultra state read in the page.
 */
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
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

const FLAGS = new Set(['--detail', '--year', '--page', '--viewport', '--stands', '--label', '--hour', '--dev', '--dev-only']);
const argv = process.argv.slice(2);
const positional = [];
const flags = {};
for (let i = 0; i < argv.length; i++) {
  if (FLAGS.has(argv[i])) { flags[argv[i]] = argv[++i]; continue; }
  if (argv[i].startsWith('--')) { flags[argv[i]] = true; continue; }
  positional.push(argv[i]);
}
const ROOT = path.resolve(positional[0] ?? '.');
const OUT = path.resolve(positional[1] ?? '/tmp/ultra-shots');
const YEAR = flags['--year'] ?? '1904';
const PAGE = flags['--page'] ?? '/renderers/web/index.html';
const LABEL = flags['--label'] ?? 'after';
const CHECK = !!flags['--zero'];
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const VP = flags['--viewport'] ?? 'desktop';
mkdirSync(OUT, { recursive: true });

// A walk stand { local_e, local_n, yaw_deg, pitch_deg } or a fly stand (altitude_m).
const STANDS = {
  1904: [
    { name: 'kimball-sidewalk', walk: { local_e: 1411, local_n: -3236, yaw_deg: 44, pitch_deg: 15 } },
    { name: 'glessner-sidewalk', walk: { local_e: 1393.5, local_n: -3219.5, yaw_deg: 224, pitch_deg: 14 } },
    { name: 'kimball-front', walk: { local_e: 1404, local_n: -3236, yaw_deg: 57, pitch_deg: 12 } },
    { name: 'glessner-front', walk: { local_e: 1397, local_n: -3223, yaw_deg: 251, pitch_deg: 9 } },
    { name: 'glessner-corner', walk: { local_e: 2210, local_n: -4890, yaw_deg: 220, pitch_deg: 2 } },
    { name: 'prairie-south', walk: { local_e: 2236, local_n: -4900, yaw_deg: 180, pitch_deg: 1 } },
    // The WebGPU look test's stands (renderers/web-hd/js/look.js), so both are shot from one place.
    { name: 'glessner-spawn', walk: { local_e: 1410.12, local_n: -3218.01, yaw_deg: 264.94, pitch_deg: 0 } },
    { name: 'prairie-down', walk: { local_e: 1402, local_n: -3190, yaw_deg: 190, pitch_deg: 2 } },
    { name: 'glessner-above', fly: { local_e: 1408.7, local_n: -3195.4, altitude_m: 22, yaw_deg: 234, pitch_deg: -13 } },
  ],
  1871: [
    { name: 'clark-bridge-approach', walk: { local_e: 575, local_n: 140, yaw_deg: 180, pitch_deg: -4 } },
    { name: 'lake-and-clark', walk: { local_e: 585, local_n: -110, yaw_deg: 90, pitch_deg: 2 } },
  ],
  1835: [
    { name: 'river-ships', fly: { local_e: 960, local_n: 75, altitude_m: 7, yaw_deg: 300, pitch_deg: -6 } },
  ],
  1812: [
    { name: 'fort', walk: { local_e: 1120, local_n: 20, yaw_deg: 90, pitch_deg: 2 } },
  ],
};
const only = flags['--stands'] ? new Set(flags['--stands'].split(',')) : null;
const shots = [{ name: 'spawn' }, ...(STANDS[YEAR] ?? [])].filter((s) => (only ? only.has(s.name) : s.name !== 'spawn'));

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.ktx2': 'image/ktx2', '.gz': 'application/gzip', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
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
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: VIEWPORTS[VP], deviceScaleFactor: 1 });
// --dev <ref>: draw the renderer files this branch changed as <ref> has them (Full only), so a
// Full shot here and one on the branch can be compared pixel for pixel.
const DEV = typeof flags['--dev'] === 'string' ? flags['--dev'] : null;
if (DEV) {
  const only = typeof flags['--dev-only'] === 'string' ? flags['--dev-only'].split(',') : null;
  const changed = execSync(`git diff --relative --name-only ${DEV} -- renderers/web/js`, { cwd: ROOT }).toString().split('\n').filter(Boolean)
    .filter((rel) => !only || only.some((f) => rel.endsWith(`/${f}`)));
  for (const rel of changed) {
    let body = null;
    try { body = execSync(`git show ${DEV}:chicago/4d/${rel}`, { cwd: ROOT, maxBuffer: 64 << 20 }); } catch { continue; }
    await page.route(`**/${rel}`, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body }));
  }
  console.log(`drawing ${changed.length} renderer files as ${DEV} has them`);
}
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e)); console.log('pageerror', String(e).slice(0, 300)); });
page.on('console', (m) => { if (m.type() === 'error' && /ultra|shader|program/i.test(m.text())) console.log('console', m.text().slice(0, 400)); });
await page.addInitScript((detail) => {
  localStorage.setItem('chicago4d.settings', JSON.stringify({ detail, antialias: 'on' }));
  localStorage.setItem('chicago4d.entered', '1');
}, flags['--detail'] ?? 'full');
page.setDefaultTimeout(240000);
const t0 = Date.now();
const before = flags['--prairie-before'] ? '&prairieLight=0' : '';
await page.goto(`${base}${PAGE}?year=${YEAR}${before}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 1700000, polling: 2000 });
console.log(`ready in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await page.evaluate(() => {
  window.__chicago4d.welcome?.enter?.();
  for (const b of document.querySelectorAll('button')) if (/got it|^\s*enter chicago\s*$/i.test(b.textContent ?? '')) b.click();
});
await page.waitForTimeout(1500);
if (flags['--hour']) await page.evaluate((h) => window.__chicago4d.setTime?.(h), flags['--hour']);
await page.evaluate(() => {
  document.exitPointerLock?.();
  window.__chicago4d.setAnimationHold?.(true);
  const style = document.createElement('style');
  style.textContent = 'body > *:not(#view) { visibility: hidden !important; }';
  document.head.appendChild(style);
});

/** Mean absolute difference per channel (0-255) of two screenshots, read in the page. */
async function meanDiff(a, b) {
  return page.evaluate(async ([a64, b64]) => {
    const load = (b) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = `data:image/png;base64,${b}`; });
    const [ia, ib] = await Promise.all([load(a64), load(b64)]);
    const c = document.createElement('canvas'); c.width = ia.width; c.height = ia.height;
    const g = c.getContext('2d');
    g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data;
    g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data;
    let sum = 0, over = 0;
    for (let i = 0; i < da.length; i += 4) {
      const d = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
      sum += d; if (d > 24) over++;
    }
    return { mean: +(sum / (da.length / 4) / 3).toFixed(3), changedPct: +(100 * over / (da.length / 4)).toFixed(2) };
  }, [a.toString('base64'), b.toString('base64')]);
}

const shoot = async (name) => {
  await page.waitForTimeout(2500);
  const buf = await page.screenshot({ type: 'png', timeout: 240000 });
  await writeFile(path.join(OUT, `${name}.png`), buf);
  return buf;
};

const report = { year: YEAR, viewport: VP, label: LABEL, stands: [], errors };
for (const s of shots) {
  await page.evaluate((st) => {
    const a = window.__chicago4d;
    if (st.walk) { a.setFly?.(false); a.walker.teleport(st.walk); } else if (st.fly) { a.setFly?.(true); a.walker.teleport(st.fly); }
  }, s);
  await page.waitForTimeout(8000);
  if (DEV || flags['--detail']) { await shoot(`${s.name}-${VP}-full-${LABEL}`); report.stands.push({ stand: s.name }); continue; }
  await page.evaluate(() => window.__chicago4d.setUltra(false));
  const full = await shoot(`${s.name}-${VP}-full-${LABEL}`);
  await page.evaluate(() => { const a = window.__chicago4d; a.setUltra(true); a.ultra.set({ ao: 0.9, ssr: 0.85, glass: 1 }); });
  await page.waitForTimeout(4000);
  const ultra = await shoot(`${s.name}-${VP}-ultra-${LABEL}`);
  const row = { stand: s.name, state: await page.evaluate(() => window.__chicago4d.ultraState), fullVsUltra: await meanDiff(full, ultra) };
  if (CHECK) {
    await page.evaluate(() => window.__chicago4d.ultra.set({ ao: 0, ssr: 0, glass: 0 }));
    // the finer shadow map stays, so take the null check with Full's map too
    await page.evaluate(() => { window.__chicago4d.setUltra(true); });
    const zero = await shoot(`${s.name}-${VP}-ultra-zero-${LABEL}`);
    row.fullVsUltraZero = await meanDiff(full, zero);
    await page.evaluate(() => window.__chicago4d.ultra.set({ ao: 0.9, ssr: 0.85, glass: 1 }));
  }
  console.log(JSON.stringify(row));
  report.stands.push(row);
}
await writeFile(path.join(OUT, `report-${YEAR}-${VP}-${LABEL}.json`), JSON.stringify(report, null, 2));
await browser.close();
server.close();
