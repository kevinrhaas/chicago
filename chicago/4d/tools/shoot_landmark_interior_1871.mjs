// Crosby's Opera House: street and inside shots from the published site/4d (T-4086 groundwork)
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { createRequire } from 'node:module';
const ROOT = '/home/user/chicago/site/4d';
const OUT = process.argv[2] || '/home/user/scratch/lm/out';
const VP = process.argv[3] === 'desktop' ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const ONLY = process.argv[4] ? process.argv[4].split(',') : null;
fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm' };
const TEX = '/home/user/chicago/chicago/4d/assets/textures';
const server = http.createServer((req, res) => { try {
  const p = decodeURIComponent(new URL(req.url, 'http://l').pathname);
  let file = path.join(ROOT, p);
  if (p.startsWith('/data/textures/') && !fs.existsSync(file)) file = path.join(TEX, p.slice('/data/textures/'.length));
  if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
} catch { res.writeHead(404); res.end(); } });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: VP, deviceScaleFactor: 1, reducedMotion: 'reduce' });
const page = await ctx.newPage(); page.setDefaultTimeout(300000);
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
const STEP = (n) => page.evaluate(async (k) => { for (let i = 0; i < k; i++) { window.__chicago4d.step(); await new Promise((r) => setTimeout(r, 0)); } }, n);
await page.goto(`http://127.0.0.1:${server.address().port}/1871/?interiors=1&seed=4086`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 300000, polling: 250 });
const be = await page.evaluate(() => window.__chicago4d?.error); if (be) throw Error(be);
await page.evaluate(() => { const a = window.__chicago4d; a.renderer.setAnimationLoop(null); a.setAnimationHold(true); });
await page.waitForFunction(() => ['welcome', 'world'].includes(window.__chicago4d?.welcome?.state), null, { timeout: 90000 });
await page.evaluate(() => { const a = window.__chicago4d; if (a.welcome.state === 'welcome') a.welcome.enter('spawn'); document.getElementById('control-help-gotit')?.click(); });
const ID = 'crosbys_opera_house_1871';
// the landmark's frame before it is held: from the row interior-entry made
const rec = await page.evaluate(() => window.__chicago4d.problems?.filter?.((p) => /interior|landmark/.test(p)) ?? null);
console.log('problems', rec);
// street stand: from the record main.js built (recomputed here from the sidecar via the page)
const f0 = await page.evaluate(async (id) => {
  const a = window.__chicago4d;
  const L = await import(new URL('../interiors/lib/landmark.mjs', new URL('../data/', location.href)).href);
  const D = await import(new URL('../interiors/lib/door.mjs', new URL('../data/', location.href)).href);
  const m = a.buildings?.matrixOf?.(id);
  return { m13: m?.elements?.[13] ?? null };
}, ID);
console.log('base', f0);
const shots = [
  ['street', 0, -27.18 - 16, 0, 0, -27.18, 1.5, 4],
  ['door', 0, -27.18 - 4, 0, 0, -20, 1.5, 0],
  ['hall', 0, -24, 0, 0, -6, 1.6, 2],
  ['parquet', -3.5, -4.5, -1.2, 0, 13, 0.5, 4],
  ['house_back', 0, 9, -1.2, 0, -8, 4, 14],
  ['dress_circle', 6.5, -4, 5.6, -2, 13, 1.6, -12],
  ['box', 11.5, 11, 5.6, -3, 0, 1.6, -10],
  ['saloon', 0, -12, 5.6, 6, -27, 1.6, -2],
  ['gallery', 0, -11, 14.5, 4, -27, 1.6, -4],
  ['shop', -17, -16, 0, -20, -27, 1.6, -3],
].filter((s) => !ONLY || ONLY.includes(s[0]));
// walk up to it: stand 14 m before its front, facing it, and let the prefetch hold it
const holdIt = () => page.evaluate(async (id) => {
  const a = window.__chicago4d, ie = a.interiorEntry;
  const row = ie.landmarks.find((r) => r.id === id);
  if (!row) return { why: 'no landmark row', rows: ie.landmarks.map((r) => r.id) };
  const D = await import(new URL('../interiors/lib/door.mjs', new URL('../data/', location.href)).href);
  if (ie.entries.has(id)) return { held: true, already: true };
  const f = D.contextFrame(row.landmark), [e, n] = D.toWorld(f, 0, -row.d / 2 - 3);
  a.walker.teleport({ local_e: e, local_n: n, yaw_deg: Math.atan2(row.e - e, row.n - n) * 180 / Math.PI });
  const t0 = performance.now();
  while (!ie.entries.has(id) && performance.now() - t0 < 240000) { a.step(); ie.update(0.25); await new Promise((r) => setTimeout(r, 50)); }
  return { held: ie.entries.has(id), ms: Math.round(performance.now() - t0), census: { jobs: ie.census.jobs, failed: ie.census.failed } };
}, ID);
console.log('held', JSON.stringify(await holdIt()));
let installed = false;
for (const [name, x, z, floor, lx, lz, eye, pitch] of shots) {
  const h = await holdIt(); if (!h.already) console.log('re-held', JSON.stringify(h));
  const r = await page.evaluate(async ({ id, x, z, floor, lx, lz, pitch, installed }) => {
    const a = window.__chicago4d, ie = a.interiorEntry;
    const rows = ie.landmarkRows ?? null;
    let f = ie.entries.get(id)?.frame;
    if (!f) {
      // not held yet: stand in the street before it, from its sidecar record (main.js's)
      const L = await import(new URL('../interiors/lib/landmark.mjs', new URL('../data/', location.href)).href);
      return { need: true };
    }
    const P = (px, pz) => [f.e + f.cos * px + f.sin * pz, f.n + f.sin * px - f.cos * pz];
    const [e, n] = P(x, z), [te, tn] = P(lx, lz);
    const yaw = Math.atan2(te - e, tn - n) * 180 / Math.PI;
    a.walker.state.groundY = f.y + floor;
    a.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: pitch });
    for (let i = 0; i < 6; i++) { a.step(); await new Promise((r) => setTimeout(r, 0)); }
    for (let i = 0, still = 0, was = NaN; i < 30 && still < 2; i++) { ie.update(0.5); a.step(); const now = ie.census.light?.stops; still = Number.isFinite(now) && Math.abs(now - was) < 0.01 ? still + 1 : 0; was = now; }
    a.step(); a.step();
    ie.census.drawnMax = 0; ie.census.furnitureMax = 0; ie.census.furnitureDroppedMax = 0; ie.update(0);
    const s = a.walker.state, x0 = ie.entries.get(id);
    const fur = { draws: x0.res.furniture?.draws?.length, inst: x0.res.furniture?.instances?.length, max: ie.census.furnitureMax, dropped: ie.census.furnitureDroppedMax, drawn: ie.census.drawnMax, rooms: x0.view?.rooms?.size, held: [...ie.entries.keys()] };
    return { fur, at: [s.e, s.n, s.groundY ?? null], f: { e: f.e, n: f.n, y: f.y } };
  }, { id: ID, x, z, floor, lx, lz, pitch, installed });
  if (r.need) {
    // walk up to it: teleport to the front, step until held
    const ok = await page.evaluate(async (id) => {
      const a = window.__chicago4d;
      const reg = await (await fetch(new URL('../interiors/landmarks/1871.json', new URL('../data/', location.href)))).json();
      return reg;
    }, ID);
    throw Error('not held; teleport first: ' + JSON.stringify(ok).slice(0, 200));
  }
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log(name, JSON.stringify(r));
}
console.log('errors', errs.slice(0, 10));
await browser.close(); server.close();
