/**
 * train_shots_1871.mjs — T-3945: the stands the 1871 trains are judged from (the Great Central
 * Depot and the Illinois Central's lake-front line, the depot yards, the North-Western's Wells
 * Street depot, a walker beside the line). Serves a PUBLISHED mirror (tools/publish.sh writes
 * site/4d), opens the 1871 scene, holds the animation clock and hides the HUD the way
 * qa_birdseye_1871_t3885.mjs does. At each stand it sets the trains' clock (api.trains1871.setClock)
 * to the first moment of the afternoon a train is near the stand's subject, so a before and an
 * after are the same pose and the after has a train in it. A diagnostic, not a gate.
 *
 *   node tools/train_shots_1871.mjs <site-root> <out-dir> [--label before|after]
 *        [--viewport desktop|mobile|both] [--detail full|balanced|light] [--stands a,b]
 *        [--overlay <4d source root>]
 *
 * --overlay: where a publish cannot run, serve the page (walk/) and the trains' and railway's data
 * from the source tree over the mirror (publish.sh copies renderers/web to walk/ whole), the rest
 * from the mirror. A stand-in for a published after, and said so in the report.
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

const FLAGS = new Set(['--viewport', '--detail', '--stands', '--label', '--overlay']);
const argv = process.argv.slice(2);
const positional = [], flags = {};
for (let i = 0; i < argv.length; i++) { if (FLAGS.has(argv[i])) { flags[argv[i]] = argv[++i]; continue; } positional.push(argv[i]); }
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/trains-1871');
const LABEL = flags['--label'] ?? 'after';
const DETAIL = flags['--detail'] ?? 'full';
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT_VP = (flags['--viewport'] ?? 'both') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport']];
mkdirSync(OUT, { recursive: true });

// eye: [e, n, altitude]; target: [e, n, height]; or a walk stand. `subject`: where a train is wanted.
const STANDS = [
  { name: 'great-central-yard', eye: [1215, -760, 95], target: [1300, -200, 0], subject: [1295, -420] },
  { name: 'great-central-shed', eye: [1352, -330, 22], target: [1295, -120, 3], subject: [1290, -150] },
  { name: 'lake-front-line', eye: [1150, -1500, 40], target: [1300, -1150, 2], subject: [1298, -1250] },
  { name: 'lake-front-walk', walk: { local_e: 1268, local_n: -1050, yaw_deg: 150, pitch_deg: 1 }, subject: [1296, -1150] },
  { name: 'city-and-lake', eye: [2100, -2600, 520], target: [900, -700, 0], subject: [1300, -1500] },
  { name: 'wells-street-depot', eye: [430, 330, 70], target: [180, 190, 0], subject: [150, 190] },
  { name: 'lasalle-street-yard', eye: [520, -1420, 70], target: [380, -1650, 0], subject: [390, -1500] },
  { name: 'union-depot', eye: [80, -560, 70], target: [-110, -700, 0], subject: [-110, -700] },
  // the owner's stand (2026-12-01): North Water Street under the State Street viaduct, looking east;
  // the North-Western's switching engine passing under it
  { name: 'state-viaduct-walk', walk: { local_e: 772, local_n: 202.5, yaw_deg: 93, pitch_deg: 2 }, subject: [880, 196], want: { id: 'cnw_north_water', e: [866, 906] } },
  // on the track itself, west of the viaduct, looking east through its bents (the owner's own view)
  { name: 'state-viaduct-track', walk: { local_e: 762, local_n: 196.4, yaw_deg: 90, pitch_deg: 3 }, subject: [880, 196], want: { id: 'cnw_north_water', e: [870, 906] } },
  // from over the river bank, looking north down on the track where it passes under the viaduct
  { name: 'state-viaduct-above', eye: [815, 150, 45], target: [845, 198, 2], subject: [840, 196], want: { id: 'cnw_north_water', e: [866, 906] } },
  { name: 'state-viaduct-kinzie', eye: [880, 250, 16], target: [815, 196, 3], subject: [830, 196], want: { id: 'cnw_north_water', e: [850, 885] } },
];
const only = flags['--stands'] ? new Set(flags['--stands'].split(',')) : null;
const shots = only ? STANDS.filter((s) => only.has(s.name)) : STANDS;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.gz': 'application/gzip', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const OVERLAY = flags['--overlay'] ? path.resolve(flags['--overlay']) : null;
const OVERLAID_DATA = ['transport/trains_1871.json', 'railway/1871.json', 'railway/1871_spec.json', 'context/1871/viaducts_1871.json', 'scenes/1871.json'];
function overlaid(p) {
  if (!OVERLAY) return null;
  if (p.startsWith('/4d/walk/')) return path.join(OVERLAY, 'renderers/web', p.slice('/4d/walk/'.length));
  for (const d of OVERLAID_DATA) if (p === `/4d/data/${d}`) return path.join(OVERLAY, 'data', d);
  return null;
}
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const pathname = decodeURIComponent(url.pathname);
  let file = path.join(ROOT, pathname);
  const over = overlaid(pathname.endsWith('/') ? pathname + 'index.html' : pathname);
  if (over) { try { await readFile(over); file = over; } catch { /* the mirror's */ } }
  try {
    if (file.endsWith('/')) file = path.join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end('nope'); }
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });

const report = { label: LABEL, detail: DETAIL, overlay: OVERLAY, viewports: {} };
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
    for (const b of document.querySelectorAll('button')) if (/got it|^\s*enter chicago\s*$/i.test(b.textContent ?? '')) b.click();
  });
  await page.waitForTimeout(1500);
  await page.waitForFunction(() => window.__chicago4d?.trains1871 || !/trains-1871/.test(String(window.__chicago4d?.problems ?? '')), null, { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.textContent = 'body > *:not(#view) { visibility: hidden !important; }';
    document.head.appendChild(style);
  });
  const rows = [];
  for (const t of shots) {
    await page.evaluate(() => window.__chicago4d.setAnimationHold?.(false));
    await page.evaluate((s) => {
      const a = window.__chicago4d;
      if (s.walk) { a.setFly?.(false); a.walker.teleport(s.walk); return; }
      a.setFly?.(true);
      const [eye, target] = [s.eye, s.target];
      a.walker.teleport({ local_e: eye[0], local_n: eye[1], altitude_m: eye[2],
        yaw_deg: Math.atan2(target[0] - eye[0], target[1] - eye[1]) * 180 / Math.PI,
        pitch_deg: Math.atan2(target[2] - eye[2], Math.hypot(target[0] - eye[0], target[1] - eye[1])) * 180 / Math.PI });
    }, t);
    // the first moment from 3 p.m. a train is within 120 m of the subject (none before T-3945: no trains)
    const when = await page.evaluate((s) => {
      const tr = window.__chicago4d.trains1871;
      if (!tr) return null;
      for (let c = 15 * 3600; c < 21 * 3600; c += s.want ? 4 : 20) {
        tr.setClock(c);
        tr.update(0, window.__chicago4d.camera ?? null);
        if (s.want) {
          const x = tr.snapshot().shown.find((t) => t.id === s.want.id);
          if (x && x.at[0] >= s.want.e[0] && x.at[0] <= s.want.e[1]) {
            // moving, not standing at the end of its beat: a second on it has moved
            tr.update(1, window.__chicago4d.camera ?? null);
            const y = tr.snapshot().shown.find((t) => t.id === s.want.id);
            if (y && y.speed > 0.5) return c;
          }
          continue;
        }
        const near = tr.nearest(s.subject[0], s.subject[1]);
        if (near && near.d < 120) return c;
      }
      return null;
    }, t);
    await page.evaluate((c) => { const tr = window.__chicago4d.trains1871; if (tr && c !== null) tr.setClock(c); }, when);
    await page.waitForTimeout(5000);
    await page.evaluate(() => window.__chicago4d.setAnimationHold?.(true));
    await page.waitForTimeout(1200);
    const stats = await page.evaluate(() => {
      const a = window.__chicago4d, s = a.stats?.() ?? {};
      return { triangles: s.triangles, drawCalls: s.drawCalls, trains: a.trains1871?.snapshot?.() ?? null };
    });
    const file = path.join(OUT, `${LABEL}-${t.name}-${vp}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 240000 });
    rows.push({ stand: t.name, file, when, triangles: stats.triangles, drawCalls: stats.drawCalls, drawn: stats.trains?.drawn ?? null, shown: stats.trains?.shown?.length ?? null });
    console.log(`${vp} ${t.name}: clock ${when} tris ${stats.triangles} calls ${stats.drawCalls} trains shown ${stats.trains?.shown?.length ?? '-'} drawn ${JSON.stringify(stats.trains?.drawn ?? null)}`);
  }
  report.viewports[vp] = { stands: rows, errors };
  if (errors.length) console.log(`${vp} pageerrors:`, errors.slice(0, 5));
  await page.close();
}
await writeFile(path.join(OUT, `report-${LABEL}-${DETAIL}.json`), JSON.stringify(report, null, 2));
await browser.close();
server.close();
