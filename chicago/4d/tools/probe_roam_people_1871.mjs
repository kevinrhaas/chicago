#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-3553 (the owner, 2026-12-05: "in 1871 we have TONS of blurry people walking around in all of
// the free roam"): WHO NEAR THE EYE IS A WHOLE FIGURE AND WHO IS THE CROWD'S COARSE BODY, in an
// 1871 free roam. Boots 1871, opens a roam from Home (ROAM=after|fire|before), stands at the
// roam's first place (or AT=e,n facing YAW), and every second for SECONDS counts the people
// drawn within NEAR_M (default 20 m): whole figures drawn, and crowd drawings (the shared
// middle body, or a card) with what they are (a source walker, a day person, waiting/handing).
// Screenshots at the end. Serves SMOKE_ROOT or the source tree.
// T-4293 (the 1871 Mac check, 2026-12-24): it counted only the people layer's own figures, so the
// street crowd's walkers made whole (crowd-walkers.js) always read 0 whole figures. They are read
// now from humans.guests, each against the level its distance asks (`figsReady`, `walkerFigs`,
// `walkerReady`), with the build queue's depth (`pending`) and its cancellations since load.
//   ROAM=after QA_DESKTOP=1 OUT=/tmp/roam node tools/probe_roam_people_1871.mjs
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.OUT || '/tmp/roam-people';
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP, ROAM = process.env.ROAM || 'after', SECONDS = Number(process.env.SECONDS || 40), NEAR_M = Number(process.env.NEAR_M || 20);
const AT = process.env.AT ? process.env.AT.split(',').map(Number) : null, YAW = Number(process.env.YAW || 0), PITCH = Number(process.env.PITCH || -3);
const DETAIL = process.env.DETAIL || null;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const override = new Map((process.env.OVERRIDE || '').split(',').filter(Boolean).map((x) => x.split('=')));
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let p = path.join(site, url);
  for (const [k, v] of override) if (url.endsWith(k)) p = v;
  try {
    if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const swift = !process.env.REAL_GPU;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, headless: swift || !!process.env.HEADLESS,
  args: swift ? ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
const viewport = desktop ? { width: Number(process.env.VIEW_W || 1280), height: Number(process.env.VIEW_H || 800) } : { width: 390, height: 780 };
const SHOTS = (process.env.SHOTS || '').split(',').filter(Boolean).map(Number);
const context = await browser.newContext({ viewport, deviceScaleFactor: swift ? 1 : 2, isMobile: !desktop, hasTouch: !desktop });
const page = await context.newPage(); page.setDefaultTimeout(3600000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const tag = `${ROAM}-${desktop ? 'desktop' : 'phone'}`;
const t00 = Date.now(); const log = (...a) => console.log(`[${((Date.now() - t00) / 1000).toFixed(0)}s]`, ...a);
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 3600000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  log('ready');
  if (DETAIL) await page.evaluate((d) => window.__chicago4d.setDetail(d), DETAIL);
  const id = { after: 'welcome-after-fire', fire: 'welcome-fire', before: 'home-roam' }[ROAM];
  await page.click(`#${id}`);
  if (ROAM === 'after') await page.waitForSelector('.after-fire', { timeout: 900000 });
  await page.evaluate(() => { document.getElementById('control-help-gotit')?.click(); document.exitPointerLock?.(); });
  // The roam's bar folded, as the owner had it, so the street is in view.
  await page.evaluate(() => { const r = document.querySelector('.after-fire, .fire-clock'); if (r && r.dataset.folded !== 'yes') r.querySelector('.fire-clock-fold')?.click(); });
  if (AT) await page.evaluate(({ AT, YAW, PITCH }) => window.__chicago4d.walker.teleport({ local_e: AT[0], local_n: AT[1], yaw_deg: YAW, pitch_deg: PITCH }), { AT, YAW, PITCH });
  log('roam open', await page.evaluate(() => { const a = window.__chicago4d, gl = a.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info');
    return { e: Math.round(a.walker.state.e), n: Math.round(a.walker.state.n), yaw: Math.round(a.walker.bearingDeg ?? -1), detail: a.detail, fire: a.fire?.time?.(), gpu: x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : '?' }; }));
  const rows = [];
  const t0 = Date.now();
  for (let s = 0; s < SECONDS; s++) {
    const r = await page.evaluate(async (NEAR_M) => {
      const a = window.__chicago4d;
      // The page's own module (the URL it imported), for the build queue it shares.
      const H = await import('/renderers/web/js/humans.js').catch(() => null);
      // T-4293: the street crowd's walkers made whole figures (humans.guests) are figures too, and
      // each is read against the level its distance asks (the people's budget's bands, no hysteresis).
      const budget = a.peopleBudget?.drawn ?? null, bands = budget?.lodBands ?? [12, 30, 60], allowed = budget?.allowedLods ?? [0, 1, 2, 3];
      const want = (d) => { let l = bands.findIndex((b) => d < b); if (l < 0) l = bands.length; return Math.min(Math.max(l, allowed[0]), allowed[allowed.length - 1]); };
      const drawn = (x) => !x.disposed && !x.indoors && x.distance < NEAR_M && x.body && x.root?.visible !== false;
      const guests = (a.humans.guests ?? []).filter(drawn);
      const figs = [...a.humans.actors.filter(drawn), ...guests].map((x) => ({ id: x.id, d: +x.distance.toFixed(1), lod: x.body.lod, ready: x.body.lod <= want(x.distance) }));
      const turns = H?.buildTurnStats?.() ?? null;
      const crowd = (a.crowd?.sample?.(200) ?? []).filter((p) => p.d < NEAR_M && p.wm > 0.5);
      const src = crowd.filter((p) => /^fire:|^tun/.test(p.key)).length;
      return { figs: figs.length, figsReady: figs.filter((f) => f.ready).length, walkerFigs: guests.length, walkerReady: figs.filter((f) => f.ready && /^(walker|stander):/.test(f.id)).length,
        pending: H?.pendingBuilds?.() ?? null, cancelled: turns?.cancelled ?? null, lods: figs.map((f) => f.lod).join(''), coarse: crowd.length, coarseSource: src, coarseDay: crowd.length - src,
        waiting: crowd.filter((p) => p.built || p.handing).length, near: crowd.slice(0, 6).map((p) => `${p.key.slice(0, 22)}@${p.d}${p.handing ? 'H' : ''}${p.built ? 'B' : ''}`).join(' '),
        walkersNow: a.crowd?.census?.().walkersNow ?? null, walkersMade: a.crowd?.census?.().walkers ?? 0,
        walkerWaiting: crowd.filter((p) => p.walker === 'waiting').length,
        stats: a.crowd?.census?.() ? { handed: a.crowd.census().handed, mid: a.crowd.census().mid } : null };
    }, NEAR_M);
    r.t = Math.round((Date.now() - t0) / 1000);
    rows.push(r);
    if (s % 5 === 0) log(JSON.stringify(r));
    if (SHOTS.includes(s)) await page.screenshot({ path: path.join(out, `${tag}-${String(s).padStart(3, '0')}s.jpg`), type: 'jpeg', quality: 90 });
    await page.waitForTimeout(Math.max(0, (s + 1) * 1000 - (Date.now() - t0)));
  }
  await page.screenshot({ path: path.join(out, `${tag}.jpg`), type: 'jpeg', quality: 88 });
  const last = rows.slice(-10);
  const avg = (k) => +(last.reduce((x, r) => x + r[k], 0) / last.length).toFixed(1);
  const summary = { tag, walkers: avg('walkersNow'), figs: avg('figs'), figsReady: avg('figsReady'), walkerFigs: avg('walkerFigs'), walkerReady: avg('walkerReady'), coarse: avg('coarse'), coarseSource: avg('coarseSource'), coarseDay: avg('coarseDay'), errors: errors.slice(0, 5) };
  fs.writeFileSync(path.join(out, `${tag}.json`), JSON.stringify({ summary, rows }, null, 1));
  log('SUMMARY', JSON.stringify(summary));
} catch (e) { log('ERROR', String(e)); }
await browser.close(); server.close();
