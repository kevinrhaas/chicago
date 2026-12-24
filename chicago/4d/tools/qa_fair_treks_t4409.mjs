#!/usr/bin/env node
// T-4409 — the fair treks, driven as a visitor plays them: Home's Treks beside Free roam, a trek
// picked there going into the town at its gate, then every trek of the year goal by goal (stood at
// each goal the way a walk would arrive, a board goal boarded with R and Enter at its stop), with
// the walking router's length of each leg. Page screenshots at Home and at each goal.
//   QA_YEAR=1933 QA_DESKTOP=1 QA_OUT=/tmp/fair-treks node tools/qa_fair_treks_t4409.mjs   (phone without QA_DESKTOP)
//   QA_ONLY=rocket-car  one trek only
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const year = process.env.QA_YEAR || '1933';
const out = process.env.QA_OUT || path.join(os.tmpdir(), `fair-treks-${year}`);
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP;
const only = process.env.QA_ONLY || null;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  try {
    if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const viewport = desktop ? { width: 1280, height: 800 } : { width: 390, height: 780 };
const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: !desktop, hasTouch: !desktop });
const page = await context.newPage(); page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const tag = desktop ? 'desktop' : 'phone';
const frames = (n) => page.evaluate((n) => { const a = window.__chicago4d; for (let i = 0; i < n; i++) a.step(); }, n);
const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
const shot = async (name) => { const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 600000 }); console.log('  wrote', file); };
const state = () => page.evaluate(() => {
  const a = window.__chicago4d, b = document.getElementById('trek-banner');
  return { trek: a.treks?.state ?? null, at: { e: Math.round(a.walker.state.e), n: Math.round(a.walker.state.n) },
    aboard: a.transitRide?.aboard ?? (a.ferrisRide?.active ? { word: 'ferris', phase: a.ferrisRide.phase } : null),
    banner: b && !b.hidden ? [...b.querySelectorAll('.tb-n, .tb-goal, .tb-clock, .tb-dir, .tb-left')].map((x) => x.textContent).join(' | ') : null,
    modal: document.querySelector('.trek-modal h2')?.textContent ?? null };
});
const bearing = (a, b) => ((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI) + 360) % 360;
const stand = async (e, n, yaw, pitch = 0) => {
  await page.evaluate(([e, n, yaw, pitch]) => window.__chicago4d.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: pitch }), [e, n, yaw, pitch]);
  for (let i = 0; i < 2; i++) { await frames(10); await settle(200); }
  return state();
};
// A choice on the card: take the first (it carries the trek's item, where there is one).
const choose = async () => {
  const b = await page.$('[data-choice]');
  if (b) { await b.click().catch(() => {}); await settle(600); await frames(10); }
};
const report = { tag, year, home: null, treks: [] };
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=${year}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 1800000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await page.waitForFunction(() => !!window.__chicago4d?.treks && !document.getElementById('welcome-treks')?.hidden, null, { timeout: 300000, polling: 1000 });
  await settle(1000);
  await shot('01-home');
  await page.click('#welcome-treks');
  await settle(800);
  await shot('02-home-treks');
  report.home = await page.evaluate(() => ({ items: [...document.querySelectorAll('#welcome-treks-content [data-trek]')].map((b) => b.dataset.trek),
    expanded: document.getElementById('welcome-treks').getAttribute('aria-expanded') }));
  const treks = await page.evaluate(() => window.__chicago4d.treks.list);
  // The first pick from Home: into the town, at its gate.
  const first = only ?? treks[0].id;
  await page.click(`#welcome-treks-content [data-trek="${first}"]`);
  await page.evaluate(() => { document.getElementById('control-help-gotit')?.click(); document.exitPointerLock?.(); });
  for (let i = 0; i < 6; i++) { await frames(20); await settle(500); }
  await shot('03-from-home');
  report.fromHome = await state();
  for (const k of treks) {
    if (only && k.id !== only) continue;
    const r = { id: k.id, legs: [], goals: [] };
    if (!(k.id === first && report.fromHome?.trek?.id === first)) await page.evaluate((id) => window.__chicago4d.treks.start(id, { jump: true }), k.id);
    for (let i = 0; i < 4; i++) { await frames(20); await settle(400); }
    // The walking router's length of every leg (as the trek's Guide me plans it).
    r.legs = await page.evaluate((k) => {
      const a = window.__chicago4d, pts = [k.start.at, ...k.goals.map((g) => g.at)], legs = [];
      for (let i = 1; i < pts.length; i++) {
        if (k.goals[i - 2]?.kind === 'board') { legs.push({ to: k.goals[i - 1].id, ride: true }); continue; }
        const from = { e: pts[i - 1][0], n: pts[i - 1][1] }, to = { e: pts[i][0], n: pts[i][1] };
        let plan = null;
        try { a.router.prepare?.(from, to); plan = a.router.plan(from, to, { mode: 'walk' }); } catch (e) { plan = { error: String(e) }; }
        let m = 0; const p = plan?.points ?? [];
        for (let j = 1; j < p.length; j++) m += Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]);
        legs.push({ to: k.goals[i - 1].id, m: Math.round(m), ok: p.length > 1, error: plan?.error });
      }
      return legs;
    }, k);
    r.walk_m = r.legs.reduce((s, l) => s + (l.m ?? 0), 0);
    r.walk_s = Math.round(r.walk_m / 4.47);
    let prev = k.start.at;
    for (const [i, g] of k.goals.entries()) {
      let s;
      if (g.kind === 'board') {
        s = await stand(g.at[0], g.at[1], bearing(prev, g.at));
        if (g.vehicle === 'ferris_wheel') {
          // 1893: buy the ticket at the west booth, climb to a landing, wait for the car, board.
          const w = await page.evaluate(() => { const f = window.__chicago4d.contextCity.group.getObjectByName('context:fair:ferris-wheel-1893')?.userData.ferris;
            return f && { e: f.e, n: f.n, p: f.platforms.map((p) => ({ e: p.e, n: p.n, y: p.y })) }; });
          await stand(w.e - 4.76, w.n + 19.066, 180);
          await page.evaluate(() => window.__chicago4d.ferrisRide.act('pay'));
          const p = w.p[2];
          await page.evaluate((p) => window.__chicago4d.walker.teleport({ local_e: p.e + 1, local_n: p.n, platformY: p.y, yaw_deg: 180 }), p);
          for (let j = 0; j < 8; j++) { await frames(20); await settle(250); }
          await page.evaluate(() => window.__chicago4d.ferrisRide.act('board'));
        } else {
          // An elevated stop (the 1893 Intramural): stand on its platform, not the ground under it.
          const up = await page.evaluate(([e, n]) => {
            const ft = window.__chicago4d.contextCity?.fairTransit;
            const st = ft?.services.flatMap((s) => s.stops).find((s) => s.raised && Math.hypot(s.e - e, s.n - n) < 3);
            return st ? { e: st.e, n: st.n, y: st.y, yaw: st.yaw_deg ?? 0 } : null;
          }, g.at);
          if (up) {
            await page.evaluate((p) => window.__chicago4d.walker.teleport({ local_e: p.e, local_n: p.n, platformY: p.y, yaw_deg: p.yaw }), up);
            for (let j = 0; j < 4; j++) { await frames(10); await settle(250); }
          }
          await page.keyboard.press('r'); await settle(500); await frames(5);
          await page.keyboard.press('Enter');
        }
        await settle(2500);
        for (let j = 0; j < 4; j++) { await frames(10); await settle(300); }
        s = await state();
        await shot(`${k.id}-${i + 1}-${g.id}`);
        await choose();
        // Off again: the next goal stands where the ride sets down.
        await page.evaluate(() => { const a = window.__chicago4d, t = a.transitRide; if (t?.aboard) t.leave?.('travel', { land: false }); if (a.ferrisRide?.active) a.ferrisRide.cancel?.(); });
        await settle(500); await frames(10);
        // A ride that names its stop (`ride_to`): off on that stop's platform, the walk planned down from it.
        if (g.ride_to) {
          const off = await page.evaluate(([e, n]) => {
            const ft = window.__chicago4d.contextCity?.fairTransit;
            const st = ft?.services.flatMap((s) => s.stops).find((s) => s.raised && Math.hypot(s.e - e, s.n - n) < 3);
            return st ? { e: st.e, n: st.n, y: st.y, yaw: st.yaw_deg ?? 0 } : null;
          }, g.ride_to.at);
          if (off) {
            await page.evaluate((p) => window.__chicago4d.walker.teleport({ local_e: p.e, local_n: p.n, platformY: p.y, yaw_deg: p.yaw }), off);
            for (let j = 0; j < 6; j++) { await frames(10); await settle(300); }
            r.off = await state();
            await shot(`${k.id}-${i + 1}-${g.id}-off`);
          }
        }
      } else {
        const yaw = g.look_at ? bearing(g.at, g.look_at) : bearing(prev, g.at);
        s = await stand(g.at[0], g.at[1], yaw, g.kind === 'look' ? 8 : 0);
        await shot(`${k.id}-${i + 1}-${g.id}`);
        await choose();
      }
      r.goals.push({ id: g.id, kind: g.kind, ...s });
      prev = g.at;
    }
    await page.waitForSelector('.trek-complete', { timeout: 30000 }).catch(() => {});
    await settle(800); await frames(10);
    r.end = await state();
    await shot(`${k.id}-complete`);
    await page.click('.trek-modal button[data-id="keep"]').catch(() => {});
    await settle(500);
    report.treks.push(r);
    console.log(JSON.stringify({ id: r.id, walk_m: r.walk_m, walk_s: r.walk_s, par: k.par_s, legs: r.legs, end: r.end?.modal, goals: r.goals.map((g) => [g.id, g.trek?.index, g.trek?.phase, g.aboard?.word]) }));
  }
} catch (error) {
  console.error(error);
  report.failure = String(error);
} finally {
  report.errors = errors;
  fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify(report, null, 1));
  console.log(JSON.stringify({ errors, failure: report.failure ?? null }));
  await browser.close();
  server.close();
}
