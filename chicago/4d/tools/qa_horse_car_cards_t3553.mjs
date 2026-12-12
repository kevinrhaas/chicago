/**
 * qa_horse_car_cards_t3553.mjs — Kevin 2026-12-11 (State Street at Marble Place, 1871: "distance
 * trolley cars just kind of appear out of no where"). A diagnostic, not a gate; one browser at a time.
 *
 *   node tools/qa_horse_car_cards_t3553.mjs <site-root> <out-dir> [--label after] [--viewport desktop|mobile]
 *        [--clocks 100,140] [--find] [--detail full|balanced|light]
 *
 * Serves a PUBLISHED mirror (tools/publish.sh), stands on State Street a little south of Madison
 * looking south (Kevin's view), holds the horse railways' clock at each of --clocks and shoots with
 * the HUD hidden. --find (needs the cards: an after mirror) steps the clock and prints the clocks at
 * which a State Street car is drawn as a card between 220 and 420 m ahead. Then lets the clock run
 * while the walker walks south and counts pops: a car in view and within the cards' reach that is
 * drawn (built or card) where it was not the frame before, at more than a third of its picture.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

async function loadPlaywright() {
  let ns;
  try { ns = await import('playwright'); } catch { ns = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.js')); }
  return ns.chromium ? ns : ns.default;
}
const { chromium } = await loadPlaywright();
const argv = process.argv.slice(2);
const flags = {}; const positional = [];
for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) flags[argv[i]] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? '1' : argv[++i]; else positional.push(argv[i]); }
const ROOT = path.resolve(positional[0] ?? 'site');
const OUT = path.resolve(positional[1] ?? '/tmp/horse-car-cards');
const LABEL = flags['--label'] ?? 'after';
const VP = flags['--viewport'] ?? 'desktop';
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
const EYE = { local_e: +(flags['--e'] ?? 836), local_n: +(flags['--n'] ?? -600), yaw_deg: +(flags['--yaw'] ?? 180), pitch_deg: 2 };
mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.gz': 'application/gzip' };
const server = createServer(async (req, res) => {
  let file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try { if (file.endsWith('/')) file = path.join(file, 'index.html'); const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }); res.end(body); } catch { res.writeHead(404).end('nope'); }
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: VIEWPORTS[VP], deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((detail) => { localStorage.setItem('chicago4d.entered', '1'); if (detail) localStorage.setItem('chicago4d.settings', JSON.stringify({ detail })); }, flags['--detail'] ?? null);
page.setDefaultTimeout(240000);
await page.goto(`${base}/4d/walk/?year=1871`, { waitUntil: 'load' });
console.log('loading', new Date().toISOString());
await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 1200000 });
console.log('ready', new Date().toISOString());
await page.evaluate(async () => {
  const welcome = window.__chicago4d.welcome, deadline = Date.now() + 120000;
  while (welcome.state !== 'world' && Date.now() < deadline) { if (welcome.state === 'welcome') welcome.enter('spawn'); if (welcome.state !== 'world') await new Promise((r) => setTimeout(r, 100)); }
  document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click();
});
await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/got it|^\s*enter chicago\s*$/i.test(b.textContent ?? '')) b.click();
  void window.__chicago4d.timeOfDay?.set?.('09:15', { transient: true }); });
await page.evaluate((eye) => { const api = window.__chicago4d; api.setAnimationHold?.(false); api.setFly?.(false); api.walker.teleport(eye); }, EYE);
await page.waitForFunction(() => !!window.__chicago4d.horseRailway, null, { timeout: 120000 });
await page.waitForTimeout(20000);
const hide = await page.evaluateHandle(() => { const s = document.createElement('style'); s.textContent = 'body > *:not(#view) { visibility: hidden !important; }'; return s; });
const hasCards = await page.evaluate(() => typeof window.__chicago4d.horseRailway.cardList === 'function');
console.log('cards in this build:', hasCards);

if (flags['--dump'] && hasCards) {
  await page.evaluate((eye) => window.__chicago4d.walker.teleport(eye), EYE);
  await page.waitForTimeout(8000);
  const png = await page.evaluate(() => {
    const api = window.__chicago4d, rt = api.horseRailway.cardAtlas();
    if (!rt) return { error: 'no atlas', census: api.horseRailway.cardCensus() };
    const px = rt.pixels;
    const c = document.createElement('canvas'); c.width = rt.width; c.height = rt.height; const g = c.getContext('2d');
    const img = g.createImageData(rt.width, rt.height);
    for (let y = 0; y < rt.height; y++) img.data.set(px.subarray((rt.height - 1 - y) * rt.width * 4, (rt.height - y) * rt.width * 4), y * rt.width * 4);
    g.putImageData(img, 0, 0);
    let opaque = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 100) opaque++;
    return { url: c.toDataURL('image/png'), opaque, census: api.horseRailway.cardCensus() };
  });
  console.log('atlas:', JSON.stringify({ ...png, url: undefined }));
  if (png.url) (await import('node:fs')).writeFileSync(path.join(OUT, 'atlas.png'), Buffer.from(png.url.split(',')[1], 'base64'));
}
const found = [];
if (flags['--find'] && hasCards) {
  for (let t = +(flags['--from'] ?? 0); t < +(flags['--to'] ?? 600); t += 10) {
    const got = await page.evaluate(({ t, line, dmin, dmax }) => new Promise((res) => { const rail = window.__chicago4d.horseRailway; rail.setClock(t);
      requestAnimationFrame(() => requestAnimationFrame(() => res(rail.cardList().filter((c) => c.d > dmin && c.d < dmax && c.id.startsWith(line)))));
    }), { t, line: flags['--line'] ?? 'state_street', dmin: +(flags['--dmin'] ?? 220), dmax: +(flags['--dmax'] ?? 420) });
    if (got.length) { console.log(`clock ${t}: ${JSON.stringify(got)}`); found.push(t); }
    if (flags['--auto'] && found.length) break;
  }
}
for (const t of [...(flags['--clocks'] ?? '').split(',').filter(Boolean).map(Number), ...(flags['--auto'] ? found.slice(0, 1) : [])]) {
  await page.evaluate((eye) => window.__chicago4d.walker.teleport(eye), EYE);
  // hold the cars at t while the built ones load, then shoot
  for (let i = 0; i < 12; i++) { await page.evaluate((t) => window.__chicago4d.horseRailway.setClock(t), t); await page.waitForTimeout(1000); }
  await page.evaluate(() => window.__chicago4d.setAnimationHold?.(true));
  await page.waitForTimeout(1500);
  const state = await page.evaluate(() => { const r = window.__chicago4d.horseRailway; return { built: r.snapshot().built.map((b) => b.id), cards: r.cardList?.().slice(0, 8) ?? null, census: r.cardCensus?.() ?? null }; });
  console.log(`clock ${t}: ${JSON.stringify(state)}`);
  await page.evaluate((s) => document.head.appendChild(s), hide);
  const file = path.join(OUT, `state-st-clock${t}-${VP}-${LABEL}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
  await page.evaluate((s) => s.remove(), hide);
  await page.evaluate(() => window.__chicago4d.setAnimationHold?.(false));
  console.log('->', file);
}
if (flags['--walk']) {
  // walk south down State Street with the clock running; count cars that come into sight whole
  const pops = await page.evaluate(async ({ eye, secs }) => {
    const api = window.__chicago4d, rail = api.horseRailway, cam = api.camera ?? null;
    let prev = new Map(), pops = [], frames = 0, n = eye.local_n;
    const t0 = performance.now();
    while (performance.now() - t0 < secs * 1000) {
      n -= 1.4 * 0.1; api.walker.teleport({ ...eye, local_n: n });
      await new Promise((r) => setTimeout(r, 100));
      frames++;
      const now = new Map();
      for (const b of rail.snapshot().built) now.set(b.id, { fade: 1, e: b.e, n: b.n });
      for (const c of rail.cardList?.() ?? []) if (!now.has(c.id)) now.set(c.id, { fade: c.fade, d: c.d });
      for (const [id, v] of now) {
        const was = prev.get(id)?.fade ?? 0;
        // in front of the eye (south), within 30 degrees
        const e = v.e, ahead = v.n !== undefined ? n - v.n : null;
        if (frames > 1 && v.fade - was > 0.34 && (ahead === null || (ahead > 0 && Math.abs(e - eye.local_e) < ahead * 0.6))) pops.push({ id, from: was, to: v.fade, frame: frames });
      }
      prev = now;
    }
    return { frames, pops };
  }, { eye: EYE, secs: +flags['--walk'] });
  console.log('walk:', JSON.stringify(pops));
}
console.log(`pageerrors: ${errors.length}`, errors.slice(0, 3));
await browser.close();
server.close();
