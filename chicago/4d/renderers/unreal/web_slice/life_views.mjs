#!/usr/bin/env node
/**
 * life_views.mjs: the web's side of a comparison of people: a still from each spot, and the eye and the moment for life_app.py shots.
 *
 *   node life_views.mjs --life <life export> --spots <spots.json> --out <dir> [--settle 12] [--size 1600x900]
 *
 * spots.json: [{ name, e, n, heading, pitch }], metres east and north, degrees; the eye is the web visitor's own. At each spot
 * the page runs until its people are drawn in full, then its clock is held, and the still is taken. The moment is worked out from where
 * its walkers stand then, held against their rounds in life/people.json. Writes <name>.web.png and views.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { whereAt } from './life_walk.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => { if (v.startsWith('--')) a.push([v.slice(2), all[i + 1]]); return a; }, []));
if (!args.life || !args.spots || !args.out) { console.error('usage: life_views.mjs --life <dir> --spots <file> --out <dir>'); process.exit(1); }
const ROOT = path.resolve(args.source || path.join(HERE, '../../..')), OUT = path.resolve(args.out), [W, H] = (args.size ?? '1600x900').split('x').map(Number), settle = Number(args.settle ?? 12) * 1000;
const life = JSON.parse(fs.readFileSync(path.join(args.life, 'life/people.json'), 'utf8')), walkers = new Map(life.people.filter((p) => p.path).map((p) => [p.id, p.path])), spots = JSON.parse(fs.readFileSync(args.spots, 'utf8'));
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0])); if (file.startsWith(ROOT + path.sep) && fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
});
await new Promise((k) => server.listen(0, '127.0.0.1', k));
const { chromium } = createRequire(path.join(HERE, 'x.js'))('playwright');
const browser = await chromium.launch({ headless: false, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--window-position=-3000,-3000', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--js-flags=--max-old-space-size=16384'] });

/** The moment at which the walkers of the list stand where the page has them, and how far off the middle one of them is then. */
function moment(seen, about) {
  const known = seen.filter((p) => walkers.has(p.id)), miss = (t) => { const d = known.map((p) => { const w = whereAt(walkers.get(p.id), t); return Math.hypot(w.e - p.e, w.n - p.n); }).sort((a, b) => a - b); return d[Math.floor(d.length / 2)]; };
  let best = [Infinity, 0]; for (let t = Math.max(0, about - 120); t < about + 120; t += 0.1) { const m = miss(t); if (m < best[0]) best = [m, t]; }
  for (let t = best[1] - 0.1, end = best[1] + 0.1; t <= end; t += 0.002) { const m = miss(t); if (m < best[0]) best = [m, t]; }
  return { clock: Number(best[1].toFixed(3)), walkers: known.length, off_m: Number(best[0].toFixed(3)) };
}
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.addInitScript(() => localStorage.setItem('chicago4d.settings', JSON.stringify({ detail: 'full', timeOfDay: 'daytime' })));
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=${life.scene}&device=strong&residency=0`);
  await page.waitForFunction(() => window.__chicago4d?.ready === true || window.__chicago4d?.error, null, { timeout: 900_000 });
  await page.waitForFunction(() => window.__chicago4d.welcome?.state === 'welcome', null, { timeout: 120_000 }).catch(() => {});
  await page.evaluate(() => window.__chicago4d.welcome.enter('spawn'));
  await page.addStyleTag({ content: 'body > *:not(canvas){visibility:hidden !important} canvas#view{visibility:visible !important}' });
  const views = [], t0 = Date.now();
  for (const s of spots) {
    await page.evaluate((s) => { const a = window.__chicago4d; a.setAnimationHold(false); a.walker.teleport({ local_e: s.e, local_n: s.n, yaw_deg: s.heading, pitch_deg: s.pitch ?? 0 }); }, s);
    await page.waitForTimeout(settle);
    await page.evaluate((s) => {
      const a = window.__chicago4d; a.walker.teleport({ local_e: s.e, local_n: s.n, yaw_deg: s.heading, pitch_deg: s.pitch ?? 0 }); a.setAnimationHold(true);
      for (const v of Object.values(a)) { const o = v?.isObject3D ? v : v?.group?.isObject3D ? v.group : null; if (!o) continue; let r = o; while (r.parent) r = r.parent; if (r.isScene) { for (const c of r.children) if (['name-cards', 'traffic-cards'].includes(c.name)) c.visible = false; break; } }
    }, s);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(OUT, `${s.name}.web.png`) });
    const got = await page.evaluate((s) => {
      const a = window.__chicago4d, c = a.camera, d = c.getWorldDirection(new c.position.constructor());
      return { at: c.position.toArray(), to: d.toArray(), fov: c.fov, aspect: c.aspect, shown: { hour: a.timeOfDay?.current ?? null, sun_deg: a.world?.sun?.elevationDeg ?? null, weather: a.weather?.current ?? null, exposure: a.exposure ?? null }, crowd: a.crowd.near(s.e, s.n, 300).map((p) => ({ id: p.key, e: p.e, n: p.n })),
        whole: a.humans.actors.filter((f) => f && !f.disposed && !f.indoors && Math.hypot(f.e - s.e, f.n - s.n) < 40).map((f) => ({ id: f.personId ?? f.id, e: f.e, n: f.n })) };
    }, s);
    const deg = (r) => (r * 180) / Math.PI, when = moment(got.crowd, (Date.now() - t0) / 1000);
    views.push({ name: s.name, e: got.at[0], n: -got.at[2], eye: got.at[1], heading: (deg(Math.atan2(got.to[0], -got.to[2])) + 360) % 360, pitch: deg(Math.asin(got.to[1])), hfov: deg(2 * Math.atan(Math.tan((got.fov * Math.PI) / 360) * got.aspect)), clock: when.clock, fitted: when, shown: got.shown, whole_figures: got.whole });
    console.log(JSON.stringify({ ...views.at(-1), whole_figures: got.whole.length }));
  }
  fs.writeFileSync(path.join(OUT, 'views.json'), JSON.stringify(views, null, 1) + '\n');
} finally { await browser.close(); server.close(); }
