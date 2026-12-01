/**
 * omnibus_shots.mjs — T-3898: an omnibus at its hotel and on its way, and the transit network on
 * the minimap and the Map, in 1871. A diagnostic, not a gate; one browser at a time.
 *
 *   node tools/omnibus_shots.mjs <site-root> <out-dir> [--viewport desktop|mobile|both] [--label after]
 *
 * Serves a PUBLISHED mirror (tools/publish.sh). For each run it steps the horse railways' clock until
 * that run's first omnibus is built, stands a walker `dist` metres off it at `side` degrees from its
 * heading, holds the clock and shoots with the HUD hidden; then shoots the HUD (the minimap) and the
 * Map app over the downtown.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

async function loadPlaywright() {
  let ns;
  try { ns = await import('playwright'); } catch {
    ns = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.js'));
  }
  return ns.chromium ? ns : ns.default;
}
const { chromium } = await loadPlaywright();
const argv = process.argv.slice(2);
const flags = {}; const positional = [];
for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) flags[argv[i]] = argv[++i]; else positional.push(argv[i]); }
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/omnibus');
const LABEL = flags['--label'] ?? 'after';
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const WANT = (flags['--viewport'] ?? 'desktop') === 'both' ? ['desktop', 'mobile'] : [flags['--viewport'] ?? 'desktop'];
mkdirSync(OUT, { recursive: true });

// Which run, where along it (the hotel stand, dwelling; or under way), and the eye.
const STANDS = [
  { name: 'tremont-house-stand', run: 'omnibus_tremont_central', dwell: true, side: 50, dist: 8.5 },
  { name: 'palmer-house-stand', run: 'omnibus_palmer_rock_island', dwell: true, side: 130, dist: 9 },
  { name: 'sherman-under-way', run: 'omnibus_sherman_wells', dwell: false, side: 60, dist: 10 },
];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.gz': 'application/gzip' };
const server = createServer(async (req, res) => {
  let file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try {
    if (file.endsWith('/')) file = path.join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404).end('nope'); }
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const doc = JSON.parse(await readFile(path.join(ROOT, '4d', 'data', 'transport', 'horse_railways_1871.json'), 'utf8')
  .catch(() => readFile('data/transport/horse_railways_1871.json', 'utf8')));
const runs = new Map(doc.omnibus.runs.map((r) => [r.id, r]));

for (const vp of WANT) {
  const page = await browser.newPage({ viewport: VIEWPORTS[vp], deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { localStorage.setItem('chicago4d.entered', '1'); });
  page.setDefaultTimeout(240000);
  await page.goto(`${base}/4d/walk/?year=1871`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 600000 });
  // Into the town (the gate held open pauses the cars and their crews).
  // (smoke_renderer.mjs enterTown: wait for the welcome, then enter until it says it took.)
  console.log('entered:', await page.evaluate(async () => {
    const welcome = window.__chicago4d.welcome, deadline = Date.now() + 120000;
    while (welcome.state !== 'world' && Date.now() < deadline) {
      if (welcome.state === 'welcome') welcome.enter('spawn');
      if (welcome.state !== 'world') await new Promise((r) => setTimeout(r, 100));
    }
    document.exitPointerLock?.();
    document.getElementById('control-help-gotit')?.click();
    return welcome.state;
  }));
  await page.evaluate(() => {
    for (const b of document.querySelectorAll('button')) if (/got it|^\s*enter chicago\s*$/i.test(b.textContent ?? '')) b.click();
    void window.__chicago4d.timeOfDay?.set?.('10:30', { transient: true });
  });
  await page.waitForTimeout(2000);
  const hide = await page.evaluateHandle(() => { const s = document.createElement('style'); s.textContent = 'body > *:not(#view) { visibility: hidden !important; }'; return s; });
  for (const st of STANDS.filter((x) => !flags['--stands'] || flags['--stands'].split(',').includes(x.name))) {
    const run = runs.get(st.run);
    // At the stand, or a quarter of the way round (under way).
    const [e0, n0] = run.loop[st.dwell ? 0 : Math.floor(run.loop.length * (st.at ?? .25))];
    await page.evaluate(([e, n]) => { const api = window.__chicago4d; api.setAnimationHold?.(false); api.setFly?.(false); api.walker.teleport({ local_e: e + 12, local_n: n + 12, yaw_deg: 0, pitch_deg: 0 }); }, [e0, n0]);
    await page.waitForFunction(() => !!window.__chicago4d.horseRailway, null, { timeout: 120000 });
    let found = null, foundAt = 0;
    for (let t = 0; t < 1500 && !found; t += 20) {
      foundAt = t;
      found = await page.evaluate(({ t, id, dwell }) => {
        const rail = window.__chicago4d.horseRailway; rail.setClock(t);
        return new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => {
          const b = rail.snapshot().built.find((c) => c.id.startsWith(id) && (dwell ? c.dwell : !c.dwell));
          res(b ?? null);
        })));
      }, { t, id: st.run, dwell: st.dwell });
      if (found && Math.hypot(found.e - e0, found.n - n0) > 30) found = null;
    }
    if (!found) { console.log(`${st.name}: no omnibus found`); continue; }
    // Let the crew come into range before the clock is held (a held clock holds a figure's range
    // re-check too), then read the car again where it now stands.
    // In software a crew's figure takes the best part of a minute to load: hold the car where it
    // is by setting its clock back each second while the people layer goes on.
    for (let i = 0; i < (+flags['--crew-wait'] || 50); i++) {
      await page.evaluate((t) => window.__chicago4d.horseRailway.setClock(t), foundAt);
      await page.waitForTimeout(1000);
    }
    await page.evaluate(() => window.__chicago4d.setAnimationHold?.(true));
    found = await page.evaluate((id) => window.__chicago4d.horseRailway.snapshot().built.find((c) => c.id === id), found.id) ?? found;
    // The pose's yaw: heading = atan2(de, dn) of travel; stand `side` degrees off it.
    const head = Math.PI - found.yaw; // yawOf(de, dn) = atan2(de, -dn)
    const b = head + st.side * Math.PI / 180;
    const eye = { local_e: found.e + Math.sin(b) * st.dist, local_n: found.n + Math.cos(b) * st.dist };
    const look = Math.atan2(found.e - eye.local_e, found.n - eye.local_n) * 180 / Math.PI;
    await page.evaluate((s) => window.__chicago4d.walker.teleport(s), { ...eye, yaw_deg: (look + 360) % 360, pitch_deg: 4 });
    await page.waitForTimeout(5000);
    const after = await page.evaluate((id) => window.__chicago4d.horseRailway.snapshot().built.find((c) => c.id === id), found.id);
    console.log(`${st.name} after: ${JSON.stringify(after)}`);
    if (flags['--diag']) {
      await page.evaluate(() => window.__chicago4d.setAnimationHold?.(false));
      await page.waitForTimeout(+flags['--diag'] * 1000);
      console.log(await page.evaluate(() => JSON.stringify({ problems: window.__chicago4d.problems.filter((p) => /horse|human|crew|driver/i.test(p)).slice(-8),
        built: window.__chicago4d.horseRailway.snapshot().built.map((c) => ({ id: c.id, driver: c.driver, conductor: c.conductor })) })));
      await page.evaluate(() => window.__chicago4d.setAnimationHold?.(true));
    }
    await page.evaluate((s) => document.head.appendChild(s), hide);
    const file = path.join(OUT, `1871-${st.name}-${vp}-${LABEL}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
    await page.evaluate((s) => s.remove(), hide);
    console.log(`${st.name}: ${JSON.stringify(found)} -> ${file}`);
  }
  if (flags['--no-maps']) { await page.close(); continue; }
  // The minimap with the HUD, at State and Madison, then the Map app.
  await page.evaluate(() => { const api = window.__chicago4d; api.setAnimationHold?.(false); api.walker.teleport({ local_e: 836, local_n: -540, yaw_deg: 0, pitch_deg: 0 }); });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: path.join(OUT, `1871-minimap-${vp}-${LABEL}.jpg`), type: 'jpeg', quality: 90 });
  await page.evaluate(() => window.__chicago4d.navigator?.select?.('map', { focus: true }));
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(OUT, `1871-map-${vp}-${LABEL}.jpg`), type: 'jpeg', quality: 90 });
  // The whole field: every line at once.
  await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/^\s*whole field\s*$/i.test(b.textContent ?? '')) { b.click(); break; } });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(OUT, `1871-map-whole-${vp}-${LABEL}.jpg`), type: 'jpeg', quality: 90 });
  console.log(`${vp} pageerrors: ${errors.length}`, errors.slice(0, 3));
  await page.close();
}
await browser.close();
server.close();
