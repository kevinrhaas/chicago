/**
 * qa_horse_car_line_end_t3553.mjs — Kevin 2026-12-12 ("when a horse train gets to the end of the
 * line the horse takes themselves around ... I imagine the driver would get down and lead the horse
 * around and re-hitch"). A diagnostic, not a gate; one browser at a time.
 *
 *   node tools/qa_horse_car_line_end_t3553.mjs <site-root> <out-dir> [--line twenty_second_street]
 *        [--label after] [--viewport desktop|mobile] [--at 2,5,8,...] [--side 9] [--back 3] [--look -4]
 *
 * Serves a PUBLISHED mirror (tools/publish.sh), finds when the line's first car comes to a stand at
 * a stub (the timetable, read here in node), stands the eye beside the stub on the side the team is
 * walked round, and shoots at each --at second of the stand with the HUD hidden.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import path from 'node:path';

const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const R = await import(new URL('renderers/web/js/horse-railway-1871.js', here).href);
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
const OUT = path.resolve(positional[1] ?? '/tmp/horse-car-line-end');
const LABEL = flags['--label'] ?? 'after', VP = flags['--viewport'] ?? 'desktop';
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 780 } };
mkdirSync(OUT, { recursive: true });

// the stand, from the timetable: car k=0 of the line is at table.place(clock + 30) (horse-railway update)
const doc = JSON.parse(readFileSync(new URL('data/transport/horse_railways_1871.json', here)));
const sv = doc.services.find((s) => s.id === (flags['--line'] ?? 'twenty_second_street'));
const pathOf = R.pathOf(sv.loop, true), table = R.createTimetable({ ...sv, length_m: pathOf.length }, doc.car);
let t0 = null, stand = null;
for (let t = 0; t < table.period; t += .05) { const p = table.place(t + 30); if (p.dwell && p.dwell.u < .002) { t0 = t; stand = p; break; } }
const s = stand.dwell.end === 'a' ? 0 : sv.cusp_m[1];
const stub = pathOf.at(s), leave = pathOf.at(stand.dwell.end === 'a' ? .5 : sv.cusp_m[1] + .5);
const lf = { e: leave.de, n: leave.dn }, ll = { e: -lf.n, n: lf.e };
const side = +(flags['--side'] ?? 9), back = +(flags['--back'] ?? 0);
const eye = { local_e: stub.e + ll.e * side + lf.e * back, local_n: stub.n + ll.n * side + lf.n * back, pitch_deg: -6 };
const look = +(flags['--look'] ?? 0), lookE = stub.e + lf.e * look, lookN = stub.n + lf.n * look;
eye.yaw_deg = ((Math.atan2(lookE - eye.local_e, lookN - eye.local_n) * 180 / Math.PI) + 360) % 360;
console.log(JSON.stringify({ line: sv.id, end: stand.dwell.end, span: +stand.dwell.span.toFixed(1), t0: +t0.toFixed(2), stub: [+stub.e.toFixed(1), +stub.n.toFixed(1)], eye }));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.gz': 'application/gzip', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const server = createServer(async (req, res) => {
  let file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try { if (file.endsWith('/')) file = path.join(file, 'index.html'); const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }); res.end(body); } catch { res.writeHead(404).end('nope'); }
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: VIEWPORTS[VP], deviceScaleFactor: VP === 'mobile' ? 2 : 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => { localStorage.setItem('chicago4d.entered', '1'); });
page.setDefaultTimeout(240000);
await page.goto(`${base}/4d/walk/?year=1871`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 1200000 });
await page.evaluate(async () => {
  const welcome = window.__chicago4d.welcome, deadline = Date.now() + 120000;
  while (welcome.state !== 'world' && Date.now() < deadline) { if (welcome.state === 'welcome') welcome.enter('spawn'); if (welcome.state !== 'world') await new Promise((r) => setTimeout(r, 100)); }
  document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click();
});
await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/got it|^\s*enter chicago\s*$/i.test(b.textContent ?? '')) b.click();
  void window.__chicago4d.timeOfDay?.set?.('10:30', { transient: true }); });
await page.evaluate((eye) => { const api = window.__chicago4d; api.setAnimationHold?.(false); api.setFly?.(false); api.walker.teleport(eye); }, eye);
await page.waitForFunction(() => !!window.__chicago4d.horseRailway, null, { timeout: 120000 });
// the car built and its crew loaded, a little before the stand
for (let i = 0; i < 14; i++) { await page.evaluate((t) => window.__chicago4d.horseRailway.setClock(t), t0 - 6); await page.waitForTimeout(1000); }
const hide = await page.evaluateHandle(() => { const s = document.createElement('style'); s.textContent = 'body > *:not(#view) { visibility: hidden !important; }'; return s; });
const ats = (flags['--at'] ?? '1,4,6.5,9,12,16,20,24,27,29.5,33').split(',').map(Number);
for (const at of ats) {
  // held, and stepped here at 30 frames a second to `at` seconds into the stand (a slow software
  // renderer hands each frame a second or more, which strides the walkers out of all proportion)
  await page.evaluate(() => window.__chicago4d.setAnimationHold?.(true));
  await page.evaluate((t) => window.__chicago4d.horseRailway.setClock(t), t0 + at - 1);
  await page.evaluate((eye) => window.__chicago4d.walker.teleport(eye), eye);
  const got = await page.evaluate(({ id, at }) => {
    const api = window.__chicago4d, rail = api.horseRailway;
    const standOf = () => rail.snapshot().built.find((b) => b.id === id)?.stand ?? null;
    let n = 0;
    for (; n < 90; n++) { rail.update(1 / 30, api.camera.position, {}); const s = standOf(); if (s !== null && s >= at) break; }
    return { clock: rail.snapshot().clock, stand: standOf(), steps: n };
  }, { id: `${sv.id}:0`, at });
  await page.waitForTimeout(1200);
  const state = await page.evaluate((id) => window.__chicago4d.horseRailway.snapshot().built.filter((b) => b.id.startsWith(id)).map((b) => ({ id: b.id, dwell: b.dwell, e: b.e, n: b.n })), sv.id);
  await page.evaluate((s) => document.head.appendChild(s), hide);
  const file = path.join(OUT, `line-end-${sv.id}-${String(at).replace('.', '_')}s-${VP}-${LABEL}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
  await page.evaluate((s) => s.remove(), hide);
  await page.evaluate(() => window.__chicago4d.setAnimationHold?.(false));
  console.log(`at ${at}s (clock ${got.clock}, stand ${got.stand}):`, JSON.stringify(state), '->', file);
}
console.log(`pageerrors: ${errors.length}`, errors.slice(0, 3));
await browser.close();
server.close();
