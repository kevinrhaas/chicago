#!/usr/bin/env node
// T-4412 — before/after views of the 1893 Midway's Ice Railway and Captive Balloon, and (after)
// a ride on each. SHOT_TAG=before|after QA_DESKTOP=1 QA_OUT=/tmp/t4412 node tools/shots_t4412.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const year = '1893';
const out = process.env.QA_OUT || path.join(os.tmpdir(), 't4412-shots');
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
const tag = (desktop ? 'desktop' : 'phone') + '-' + (process.env.SHOT_TAG || 'after');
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

const views = [
  ['ice-from-midway', { e: 3150, n: -11118, yaw: 182, pitch: 2 }],
  // Not on a round metre: an eye exactly on a row of ground corners (n -11150) is drawn wrong by
  // the cloud's software renderer (a band of water shows through the ground).
  ['ice-entrance', { e: 3144.4, n: -11150.6, yaw: 180, pitch: 0 }],
  ['ice-above', { e: 3175, n: -11135, alt: 40, yaw: 196, pitch: -32 }],
  ['ice-platform', { e: 3137.5, n: -11166.2, yaw: 120, pitch: -14 }],
  ['balloon-from-midway', { e: 2923, n: -11116, yaw: 0, pitch: 12 }],
  ['balloon-car', { e: 2925.5, n: -11071.5, yaw: 340, pitch: -12 }],
  ['balloon-above', { e: 2960, n: -11125, alt: 45, yaw: 325, pitch: -22 }],
];
const report = { tag };
const ride = (stop) => page.evaluate((stop) => {
  const a = window.__chicago4d, line = a.contextCity?.fairTransit?.services.find((s) => s.stops?.[0]?.id === stop);
  const id = a.transitRide?.aboard?.id, c = line?.cars().find((x) => x.id === id) ?? line?.cars()[0];
  return c && { id: c.id, e: +c.e.toFixed(1), n: +c.n.toFixed(1), y: +c.y.toFixed(1), speed: +c.speed.toFixed(1), stop: !!c.stop,
    driven: !!c.driven, aboard: a.transitRide?.aboard?.word ?? null };
}, stop);
const board = async (stop) => {
  const place = await page.evaluate((id) => window.__chicago4d.contextCity.fairTransit.places.find((p) => p.id === id), 'stop:1893:' + stop);
  await stand(place.e, place.n, place.yaw_deg ?? 0, 0);
  await page.evaluate((s) => window.__chicago4d.contextCity.fairTransit.services.find((x) => x.stops?.[0]?.id === s).waitFor(s), stop);
  await frames(10);
  await page.keyboard.press('r'); await settle(500); await frames(5);
  await page.keyboard.press('Enter'); await settle(2500);
  for (let j = 0; j < 6; j++) { await frames(10); await settle(300); }
  return ride(stop);
};
// Run a ride's clock on by `s` seconds (the browser's own frames are slow here).
const ahead = (stop, s) => page.evaluate(([stop, s]) => {
  const line = window.__chicago4d.contextCity.fairTransit.services.find((x) => x.stops?.[0]?.id === stop);
  for (let t = 0; t < s; t += .5) line.update(.5);
}, [stop, s]);
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=${year}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 1800000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await settle(1500);
  await page.evaluate(() => { window.__chicago4d.welcome?.enter?.('spawn'); });
  await settle(1500);
  await page.evaluate(() => { document.getElementById('control-help-gotit')?.click(); document.exitPointerLock?.(); });
  if (process.env.PROBE) report.probe = await page.evaluate(() => {
    // What is drawn at the Ice Railway's ramp foot, low down: name, material and box.
    const a = window.__chicago4d, out = [];
    (a.contextCity?.group ?? a.scene)?.traverse?.((o) => {
      if (!o.isMesh || !o.geometry) return;
      o.geometry.computeBoundingBox?.();
      const b = o.geometry.boundingBox?.clone().applyMatrix4(o.matrixWorld);
      if (!b) return;
      for (const [e, n] of [[3139, -11163], [3130, -11172]]) {
        if (b.min.x <= e && b.max.x >= e && b.min.z <= -n && b.max.z >= -n && b.min.y < 3) {
          out.push({ at: [e, n], name: o.name, type: o.material?.type, mname: o.material?.name, box: [b.min.x, b.max.x, b.min.y, b.max.y, -b.max.z, -b.min.z].map((x) => Math.round(x)) });
        }
      }
    });
    return out;
  });
  for (const [name, v] of views) {
    if (only && !name.startsWith(only)) continue;
    // The balloon on its platform, between ascents.
    if (process.env.SHOT_TAG !== 'before' && name.startsWith('balloon')) await page.evaluate(() => window.__chicago4d.contextCity.fairTransit.services
      .find((s) => s.stops?.[0]?.id === 'captive_balloon').waitFor('captive_balloon'));
    await page.evaluate((v) => { const a = window.__chicago4d; a.setFly(!!v.alt);
      a.walker.teleport({ local_e: v.e, local_n: v.n, ...(v.alt ? { altitude_m: v.alt } : {}), yaw_deg: v.yaw, pitch_deg: v.pitch }); }, v);
    for (let i = 0; i < 4; i++) { await frames(20); await settle(400); }
    await shot(name);
  }
  await page.evaluate(() => window.__chicago4d.setFly(false));
  if (process.env.SHOT_TAG !== 'before' && !only) {
    report.iceBoarded = await board('ice_railway');
    await shot('ride-ice-aboard');
    // On: up the cable to the high point, then down the long straight.
    await ahead('ice_railway', 40); for (let j = 0; j < 4; j++) { await frames(10); await settle(200); }
    report.iceClimb = await ride('ice_railway');
    await shot('ride-ice-climb');
    await ahead('ice_railway', 13); for (let j = 0; j < 4; j++) { await frames(10); await settle(200); }
    report.iceDescent = await ride('ice_railway');
    await shot('ride-ice-descent');
    await page.evaluate(() => { const t = window.__chicago4d.transitRide; if (t?.aboard) t.leave?.('travel', { land: false }); });
    await settle(500); await frames(10);
    report.balloonBoarded = await board('captive_balloon');
    await shot('ride-balloon-aboard');
    await ahead('captive_balloon', 110); for (let j = 0; j < 5; j++) { await frames(10); await settle(300); }
    report.balloonUp = await ride('captive_balloon');
    await shot('ride-balloon-up');
    await page.evaluate(() => { const t = window.__chicago4d.transitRide; if (t?.aboard) t.leave?.('travel', { land: false }); });
    await settle(500); await frames(10);
    await page.evaluate(() => { const a = window.__chicago4d; a.setFly(true); a.walker.teleport({ local_e: 3400, local_n: -11300, altitude_m: 330, yaw_deg: 296, pitch_deg: 10 }); });
    for (let i = 0; i < 4; i++) { await frames(20); await settle(400); }
    await shot('balloon-aloft');
  }
} catch (error) { console.error(error); errors.push(String(error)); }
finally {
  report.errors = errors;
  fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report));
  await browser.close(); server.close();
}
