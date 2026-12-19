#!/usr/bin/env node
// T-4411 — the Chrysler demonstration field: the band, the HUMP and the cars from the terrace, from
// above, then a car boarded at its pit (R and Enter), ridden with its driver, taken in hand (W) and
// braked (S). Page screenshots and a report with the car's speed at each step.
//   QA_DESKTOP=1 QA_OUT=/tmp/chrysler-track node tools/qa_chrysler_track_t4411.mjs   (phone without QA_DESKTOP)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const year = '1933';
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'chrysler-track');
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
    aboard: a.transitRide?.aboard ?? null,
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

const report = { tag };
const car = () => page.evaluate(() => {
  const a = window.__chicago4d, t = a.contextCity?.fairTransit;
  const line = t?.services.find((s) => s.stops?.[0]?.id === 'chrysler_test_track');
  const c = line?.cars()[0];
  return c && { e: +c.e.toFixed(1), n: +c.n.toFixed(1), y: +c.y.toFixed(2), speed: +c.speed.toFixed(1), stop: !!c.stop, driven: !!c.driven, heading: Math.round(c.heading),
    aboard: a.transitRide?.aboard ?? null, hud: document.querySelector('#hud-say, .hud-say')?.textContent ?? null };
});
const hold = async (key, n) => { await page.keyboard.down(key); for (let i = 0; i < n; i++) { await frames(6); await settle(120); } await page.keyboard.up(key); };
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1933`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 1800000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await page.evaluate(() => { window.__chicago4d.welcome?.enter?.('spawn'); });
  await settle(1500);
  await page.evaluate(() => { document.getElementById('control-help-gotit')?.click(); document.exitPointerLock?.(); });
  const stop = await page.evaluate(() => window.__chicago4d.contextCity.fairTransit.places.find((p) => p.id === 'stop:1933:chrysler_test_track'));
  report.stop = stop;
  // From the terrace steps, looking west over the field; then from above.
  await stand(stop.e + 3, stop.n - 2, 250, -6);
  for (let i = 0; i < 4; i++) { await frames(20); await settle(300); }
  await shot('01-field-from-terrace');
  await stand(2330, -5455, 20, 0);
  await shot('02-hump');
  await page.evaluate(() => { const a = window.__chicago4d; a.setFly(true); a.walker.teleport({ local_e: 2450, local_n: -5470, altitude_m: 70, yaw_deg: 285, pitch_deg: -34 }); });
  for (let i = 0; i < 4; i++) { await frames(20); await settle(300); }
  await shot('03-field-from-above');
  await page.evaluate(() => window.__chicago4d.setFly(false));
  // Board at the pit with R and Enter.
  await stand(stop.e, stop.n, stop.yaw_deg ?? 250, 0);
  await page.evaluate(() => window.__chicago4d.contextCity.fairTransit.services.find((s) => s.stops?.[0]?.id === 'chrysler_test_track').waitFor('chrysler_test_track'));
  await frames(10);
  await page.keyboard.press('r'); await settle(500); await frames(5);
  await page.keyboard.press('Enter'); await settle(2500);
  for (let j = 0; j < 6; j++) { await frames(10); await settle(300); }
  report.boarded = await car();
  await shot('04-aboard');
  // The cabin from the front seat: a look across at the driver at the wheel, and back at the rear bench.
  for (const [tag, turn, pitch] of [['04b-driver', 1.15, -.3], ['04c-cabin-back', 2.6, -.2], ['04d-driver-other-way', -1.15, -.3]]) {
    await page.evaluate(([turn, pitch]) => { const s = window.__chicago4d.walker.state; s.yaw += turn; s.pitch = pitch; }, [turn, pitch]);
    for (let j = 0; j < 3; j++) { await frames(4); await settle(200); }
    await shot(tag);
    await page.evaluate(([turn]) => { const s = window.__chicago4d.walker.state; s.yaw -= turn; s.pitch = 0; }, [turn, pitch]);
  }
  // Ride with the driver until under way.
  for (let j = 0; j < 30 && !((await car())?.speed > 5); j++) { await frames(20); await settle(200); }
  report.riding = await car();
  await shot('05-riding');
  // Into the turn with the driver: his hands on the wheel as he turns it.
  const held = () => page.evaluate(() => window.__chicago4d.contextCity.fairTransit.services
    .find((s) => s.stops?.[0]?.id === 'chrysler_test_track').crews().find((c) => c.i === 0).kind);
  const straight = await held();
  for (let j = 0; j < 60 && (await held()) === straight; j++) { await frames(6); await settle(100); }
  for (let j = 0; j < 8; j++) { await frames(4); await settle(100); }
  report.turning = { kind: await held(), car: await car() };
  await page.evaluate(() => { const s = window.__chicago4d.walker.state; s.yaw += 1.15; s.pitch = -.3; });
  for (let j = 0; j < 2; j++) { await frames(2); await settle(150); }
  await shot('05b-driver-turning');
  await page.evaluate(() => { const s = window.__chicago4d.walker.state; s.yaw -= 1.15; s.pitch = 0; });
  // Take the wheel (Interact > Take the wheel, transit-ride.js T-4413), then forward held.
  report.offer = await page.evaluate(() => window.__chicago4d.transitRide.controls);
  report.took = await page.evaluate(() => window.__chicago4d.transitRide.takeControls());
  await frames(10); await settle(300);
  await hold('w', 20);
  report.drive = await page.evaluate(() => window.__chicago4d.transitRide.drive);
  report.driving = await car();
  await shot('06-driving');
  await hold('s', 25);
  report.braked = await car();
  report.handedBack = await page.evaluate(() => window.__chicago4d.transitRide.handBack());
  await frames(10); await settle(300);
  report.afterHandBack = await car();
  // The Florida Show: the stands and the tank from the arena's open side.
  await page.evaluate(() => { const t = window.__chicago4d.transitRide; if (t?.aboard) t.leave?.('travel', { land: false }); });
  await settle(500); await frames(10);
  await stand(2243.2, -4600.4, 256, -12);
  for (let i = 0; i < 3; i++) { await frames(20); await settle(300); }
  await shot('07-florida-tank');
  await stand(2226.5, -4591.2, 160, -18);
  await shot('08-florida-from-the-stands');
  report.errors = errors;
} catch (error) {
  console.error(error);
  report.failure = String(error);
} finally {
  report.errors = errors;
  fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report));
  await browser.close();
  server.close();
}
