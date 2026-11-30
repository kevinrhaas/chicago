/**
 * street_signs_shots.mjs — T-3906: the stands the street names on the corner lamps are judged
 * from, in 1871 and 1904, at a walker's eye beside a corner lamp. One browser at a time.
 *
 *   node tools/street_signs_shots.mjs <site-root> <out-dir> [--label before|after]
 *        [--viewport desktop|mobile|both] [--detail full|balanced|light] [--years 1871,1904]
 *        [--stands a,b] [--night]
 *
 * `--label before` answers every `street_furniture/<scene>.signs.json` with a 404, which is how the
 * layer stood before T-3906, so a before and an after are shot from the same published mirror
 * and the same poses. A diagnostic, not a gate: it serves a PUBLISHED mirror (tools/publish.sh),
 * holds the clock, hides the HUD, and prints the street-furniture layer's census at each stand.
 * Each stand is placed from its lamp's own record: `bearing` from the lamp to the eye, `dist`
 * metres away, looking back at the lantern.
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

const FLAGS = new Set(['--viewport', '--detail', '--stands', '--label', '--years']);
const BOOL = new Set(['--night']);
const argv = process.argv.slice(2);
const positional = [];
const flags = {};
for (let i = 0; i < argv.length; i++) {
  if (FLAGS.has(argv[i])) { flags[argv[i]] = argv[++i]; continue; }
  if (BOOL.has(argv[i])) { flags[argv[i]] = true; continue; }
  positional.push(argv[i]);
}
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/street-signs');
const LABEL = flags['--label'] ?? 'after';
const DETAIL = flags['--detail'] ?? 'full';
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'both') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport']];
const YEARS = (flags['--years'] ?? '1871,1904').split(',');
mkdirSync(OUT, { recursive: true });

const STANDS = {
  1904: [
    // The Glessner corner, 18th and Prairie, from the Prairie Avenue walk to its south: the
    // pane facing a walker coming up Prairie names the cross street.
    { name: 'glessner-corner-up-prairie', lamp: 'lamp.corner.prairie.e18th.sw', bearing: 182, dist: 6.5 },
    { name: 'glessner-corner-from-18th', lamp: 'lamp.corner.prairie.e18th.sw', bearing: 262, dist: 6 },
    { name: 'prairie-and-20th', lamp: 'lamp.corner.prairie.e20th.ne', bearing: 20, dist: 9 },
    // Close enough to read on a phone's narrow screen.
    { name: 'glessner-corner-close', lamp: 'lamp.corner.prairie.e18th.sw', bearing: 200, dist: 3.2 },
  ],
  1871: [
    { name: 'state-and-washington', lamp: 'lamp.02179', bearing: 200, dist: 6.5 },
    { name: 'clark-and-randolph', lamp: 'lamp.00367', bearing: 165, dist: 6 },
    { name: 'state-and-washington-close', lamp: 'lamp.02179', bearing: 225, dist: 3.2 },
  ],
};
const only = flags['--stands'] ? new Set(flags['--stands'].split(',')) : null;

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

const report = { label: LABEL, detail: DETAIL, years: {} };
for (const year of YEARS) {
  const furniture = JSON.parse(await readFile(path.join(ROOT, '4d', 'walk', 'data', 'street_furniture', `${year}.json`), 'utf8')
    .catch(() => readFile(path.join(ROOT, '4d', 'data', 'street_furniture', `${year}.json`), 'utf8')));
  const lamps = new Map(furniture.items.map((it) => [it.id, it]));
  const stands = (STANDS[year] ?? []).filter((s) => !only || only.has(s.name)).map((s) => {
    const l = lamps.get(s.lamp);
    const b = s.bearing * Math.PI / 180;
    const e = l.e + Math.sin(b) * s.dist; const n = l.n + Math.cos(b) * s.dist;
    const back = ((s.bearing + 180) % 360);
    return { ...s, local_e: +e.toFixed(2), local_n: +n.toFixed(2), yaw_deg: back,
      pitch_deg: +(Math.atan2(1.05, s.dist) * 180 / Math.PI).toFixed(1) };
  });
  report.years[year] = {};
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
    if (LABEL === 'before') {
      await page.route('**/street_furniture/*.signs.json*', (route) => route.fulfill({ status: 404, body: 'before T-3906' }));
    }
    page.setDefaultTimeout(240000);
    await page.goto(`${base}/4d/walk/?year=${year}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 600000 });
    await page.evaluate(() => {
      window.__chicago4d.welcome?.enter?.();
      for (const b of document.querySelectorAll('button')) {
        if (/got it|^\s*enter chicago\s*$/i.test(b.textContent ?? '')) b.click();
      }
    });
    await page.waitForTimeout(1500);
    await page.evaluate((night) => {
      const api = window.__chicago4d;
      api.setAnimationHold?.(true);
      if (night) void api.timeOfDay?.set?.('21:30', { transient: true });
      const style = document.createElement('style');
      style.textContent = 'body > *:not(#view) { visibility: hidden !important; }';
      document.head.appendChild(style);
    }, !!flags['--night']);
    const rows = [];
    for (const t of stands) {
      await page.evaluate((s) => {
        const api = window.__chicago4d;
        api.setFly?.(false);
        api.walker.teleport(s);
      }, t);
      await page.waitForTimeout(4000);
      const stats = await page.evaluate(() => {
        const api = window.__chicago4d;
        const sf = api.streetFurniture?.stats ?? {};
        const s = api.stats?.() ?? {};
        return { detail: api.detail, triangles: s.triangles, drawCalls: s.drawCalls,
          furniture: { drawCalls: sf.drawCalls, triangles: sf.triangles, signedLamps: sf.signedLamps, signsDrawn: sf.signsDrawn, signLabels: sf.signLabels } };
      });
      const file = path.join(OUT, `${year}-${t.name}-${vp}-${LABEL}${flags['--night'] ? '-night' : ''}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 240000 });
      rows.push({ stand: t.name, file, ...stats });
      console.log(`${year} ${vp} ${t.name} [${stats.detail}]: tris ${stats.triangles} calls ${stats.drawCalls} furniture ${JSON.stringify(stats.furniture)}`);
    }
    report.years[year][vp] = { stands: rows, errors };
    if (errors.length) console.log(`${year} ${vp} pageerrors:`, errors.slice(0, 3));
    await page.close();
  }
}
await writeFile(path.join(OUT, `report-${LABEL}-${DETAIL}.json`), JSON.stringify(report, null, 2));
await browser.close();
server.close();
