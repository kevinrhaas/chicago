#!/usr/bin/env node
// T-3978 (Kevin, 2026-12-03): boarding a moving omnibus and a train in 1871, in the real app. A
// diagnostic with pictures, not a gate step; tools/check_gamepad.mjs and tools/test_transit_ride.mjs are the gate.
//
//   node tools/transit_ride_shots.mjs <out-dir> [--year 1871] [--phone] [--label after]
//
// The visitor walks up to a running omnibus and a train and works Board with the keyboard (R,
// Enter) and a click, as a controller's buttons do:
//   omnibus-key    beside a moving omnibus: the Interact key says Board
//   omnibus-menu   a click on it: Board leads the Nearby menu
//   omnibus-aboard Enter: riding on the box, the bar says Riding … Get off (and its wheels turn)
//   omnibus-off    R, Enter: down beside it
//   train-menu     beside a moving train: R, Board leads the menu
//   train-aboard   Enter: riding on the coach's platform
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');

const argv = process.argv.slice(2);
const flag = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const out = path.resolve(argv.find((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--')) ?? '/tmp/transit-ride');
const year = flag('--year') ?? '1871';
const phone = argv.includes('--phone');
const label = flag('--label') ?? 'after';
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const ref = flag('--ref');
const asOf = new Map();
if (ref) {
  const changed = execFileSync('git', ['diff', '--name-only', ref, '--', 'renderers/web'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  const top = execFileSync('git', ['rev-parse', '--show-prefix'], { cwd: ROOT, encoding: 'utf8' }).trim();
  for (const f of changed) {
    const rel = f.startsWith(top) ? f.slice(top.length) : f;
    try { asOf.set(`/${rel}`, execFileSync('git', ['show', `${ref}:${top}${rel}`], { cwd: ROOT })); } catch { asOf.set(`/${rel}`, null); }
  }
}
fs.mkdirSync(out, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.bin': 'application/octet-stream' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (asOf.has(url)) {
    const bytes = asOf.get(url);
    res.writeHead(bytes ? 200 : 404, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' });
    res.end(bytes ?? '');
    return;
  }
  let file = path.join(ROOT, url);
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const lines = [];
const say = (s) => { console.log(s); lines.push(s); };
try {
  const context = await browser.newContext(phone
    ? { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (/^(no car near|lost)/.test(m.text())) say(`page: ${m.text().slice(0, 400)}`); });
  page.setDefaultTimeout(300_000);
  await page.goto(`${origin}/renderers/web/index.html?year=${year}`);
  await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 900_000, polling: 1000 });
  await page.waitForFunction(async () => {
    const w = window.__chicago4d.welcome;
    if (w?.state !== 'world') await w?.enter?.('spawn');
    return window.__chicago4d.welcome?.state === 'world';
  }, null, { timeout: 120_000, polling: 1000 });
  await page.waitForFunction(() => {
    const w = document.getElementById('welcome');
    const up = w && !w.hidden && (w.checkVisibility?.() ?? true);
    if (up) document.getElementById('home-roam')?.click();
    return !up && !document.getElementById('gate')?.checkVisibility?.();
  }, null, { timeout: 120_000, polling: 1500 }).catch(() => {});
  await page.waitForTimeout(3000);
  await page.evaluate(() => { document.exitPointerLock?.(); window.__chicago4d.navigator?.dock?.(); });
  const wait = (ms) => page.waitForTimeout(ms);
  const cdp = await context.newCDPSession(page);
  const shot = async (name) => {
    const file = path.join(out, `${label}-${phone ? 'phone' : 'desktop'}-${name}.png`);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    say(`shot ${file}`);
    return file;
  };
  const ok = (a) => a.instance?.interaction?.opens === 'resident_card' && a.identity?.kind === 'person' && !a.jauntHost && !a.indoors && !a.disposed;
  const state = () => page.evaluate(() => {
    const api = window.__chicago4d, a = document.activeElement, w = api.walker.state;
    const menu = document.querySelector('#nearby-panel .nearby-menu');
    return { ride: api.transitRide?.snapshot?.() ?? null, at: [Math.round(w.e), Math.round(w.n)],
      key: document.getElementById('btn-interact')?.textContent?.trim()?.replace(/\s+/g, ' ') ?? null,
      menu: menu ? [...menu.querySelectorAll('[data-choice]')].map((b) => `${b.dataset.choice}=${b.textContent.trim().replace(/\s+/g, ' ')}`) : null,
      focus: a?.dataset?.choice ?? a?.id ?? a?.tagName ?? null,
      banner: [...document.querySelectorAll('#travel-bar, .travel-banner, #travel')].filter((x) => x.checkVisibility?.()).map((x) => x.textContent.trim().replace(/\s+/g, ' ')).join(' | ') || null };
  });
  await page.waitForFunction(() => window.__chicago4d.horseRailway && window.__chicago4d.trains1871 && window.__chicago4d.transitRide, null, { timeout: 300_000, polling: 2000 });
  /** Stand beside a car: `side` metres off its flank, facing it. */
  const besides = (car, side = 3.2) => page.evaluate(({ car, side }) => {
    const api = window.__chicago4d;
    const fe = Math.sin(car.yaw), fn = -Math.cos(car.yaw), re = -fn, rn = fe;
    const e = car.e + re * (car.width / 2 + side), n = car.n + rn * (car.width / 2 + side);
    const bearing = (Math.atan2(car.e - e, car.n - n) * 180 / Math.PI + 360) % 360;
    api.walker.teleport({ local_e: e, local_n: n, yaw_deg: bearing, pitch_deg: -4 });
  }, { car, side });

  if (process.env.TRANSIT_TRAIN_ONLY) say('train only'); else {
  // 1. An omnibus: walk up to one where it runs, let the town build it, stand beside it as it goes.
  const bus = await page.evaluate(() => {
    const api = window.__chicago4d, w = api.walker.state;
    const p = api.horseRailway.places().filter((c) => c.omnibus).sort((a, b) => Math.hypot(a.e - w.e, a.n - w.n) - Math.hypot(b.e - w.e, b.n - w.n))[0];
    if (p) api.walker.teleport({ local_e: p.e + 12, local_n: p.n + 12 });
    return p ?? null;
  });
  say(`omnibus: ${JSON.stringify(bus)}`);
  let car = null;
  for (let i = 0; i < 40 && !car; i++) {
    await wait(3000);
    car = await page.evaluate(() => {
      const api = window.__chicago4d, w = api.walker.state;
      return api.horseRailway.boardable(w.e, w.n, 80).filter((c) => c.kind === 'omnibus')[0] ?? null;
    });
  }
  say(`built omnibus: ${JSON.stringify(car && { id: car.id, name: car.name, speed: car.speed })}`);
  if (car) {
    await besides(car);
    await wait(1500);
    say(`beside it: ${JSON.stringify(await state())}`);
    await shot('omnibus-key');
    // a click on the omnibus (the first click takes the mouse for looking about, as everywhere in the town)
    say(`under aim before the click: ${await page.evaluate(() => window.__chicago4d.transitUnderAim(null))}`);
    if (phone) await page.touchscreen.tap(195, 390); else {
      await page.mouse.click(640, 400); await wait(600);
      say(`locked: ${await page.evaluate(() => !!document.pointerLockElement)}, under aim: ${await page.evaluate(() => window.__chicago4d.transitUnderAim(null))}`);
      await page.mouse.click(640, 400);
    }
    await wait(1500);
    say(`clicked: ${JSON.stringify(await state())}`);
    await shot('omnibus-menu');
    await page.keyboard.press('Enter'); await wait(2500);
    const a = await state();
    say(`boarded: ${JSON.stringify(a)}`);
    await wait(6000);
    const b = await state();
    say(`riding (moved ${Math.round(Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]))} m): ${JSON.stringify(b)}`);
    await shot('omnibus-aboard');
    // the wheels turn: their angle now and a moment later
    const wheels = () => page.evaluate(() => {
      const g = window.__chicago4d.horseRailway.group; const out = [];
      g.traverse((o) => { if (o.isMesh && o.parent?.name?.startsWith('horse-car:') && o.position.y > 0.3 && o.position.y < 0.8) out.push(+o.rotation.x.toFixed(3)); });
      return out.slice(0, 4);
    });
    const w0 = await wheels(); await wait(1500); const w1 = await wheels();
    say(`wheel angles ${JSON.stringify(w0)} -> ${JSON.stringify(w1)}`);
    await page.keyboard.press('r'); await wait(1200);
    say(`menu aboard: ${JSON.stringify(await state())}`);
    await page.keyboard.press('Enter'); await wait(2500);
    say(`got off: ${JSON.stringify(await state())}`);
    await shot('omnibus-off');
  }

  }
  // 2. A train: an outgoing passenger train made up at its platform, the clock set a little
  // before its time, so it leaves with the visitor aboard.
  const train = await page.evaluate(() => {
    const api = window.__chicago4d, T = api.trains1871;
    const trip = T.doc.trips.find((x) => x.dir === 'out' && x.kind !== 'freight' && x.consist.includes('coach') && x.road === 'cbq')
      ?? T.doc.trips.find((x) => x.dir === 'out' && x.consist.includes('coach'));
    T.setClock(trip.t * 60 + 70);
    return { id: trip.id, road: trip.road, t: trip.t };
  });
  await wait(3000);
  const where = await page.evaluate((id) => window.__chicago4d.trains1871.snapshot().shown.find((x) => x.id === id) ?? null, train.id);
  say(`train: ${JSON.stringify({ ...train, ...where })}`);
  if (where) await page.evaluate((at) => window.__chicago4d.walker.teleport({ local_e: at[0] + 12, local_n: at[1] + 12 }), where.at);
  await wait(3000);
  // Stand beside the track ahead of the train's first coach (it is moving), facing the track,
  // and wait for it to come alongside.
  // which way it goes: the nearest car's place twice, half a second apart (its yaw may face
  // either way), then stand 10 m ahead of it on its way, 2 m off its side, facing the track
  let coach = null;
  for (let i = 0; i < 10 && !coach; i++) { if (i) await wait(1000); coach = await page.evaluate(async (id) => {
    const api = window.__chicago4d;
    const w = api.walker.state;
    const all = () => api.trains1871.boardable(w.e, w.n, 400).filter((c) => !id || c.id.startsWith(`train:${id}#`));
    const c0s = all();
    if (!c0s.length) { console.log('no car near', w.e, w.n, JSON.stringify(api.trains1871.snapshot().shown?.slice(0, 3))); return null; }
    await new Promise((r) => setTimeout(r, 500));
    const c1s = all().filter((c) => c0s.some((o) => o.id === c.id));
    if (!c1s.length) { console.log('lost', c0s.map((c) => c.id).join()); return null; }
    const c0 = c0s.find((o) => o.id === c1s[0].id), c1x = c1s[0];
    const de = c1x.e - c0.e, dn = c1x.n - c0.n, m = Math.hypot(de, dn) || 1;
    const fe = de / m, fn = dn / m;
    // the foremost boardable car, and 25 m ahead of it: the whole train comes by
    const c1 = c1s.sort((a, b) => (b.e * fe + b.n * fn) - (a.e * fe + a.n * fn))[0];
    const re = fn, rn = -fe, ahead = m > 0.2 ? 25 : 0, side = c1.width / 2 + 2;
    const pe = c1.e + fe * ahead, pn = c1.n + fn * ahead;
    const e = pe + re * side, n = pn + rn * side;
    const bearing = (Math.atan2(pe - e, pn - n) * 180 / Math.PI + 360) % 360;
    api.walker.teleport({ local_e: e, local_n: n, yaw_deg: bearing, pitch_deg: -4 });
    return { ...c1, going: [de * 2, dn * 2] };
  }, train?.id); }
  say(`facing: ${JSON.stringify(await page.evaluate(() => ({ bearing: Math.round(window.__chicago4d.walker.bearingDeg), at: [window.__chicago4d.walker.state.e, window.__chicago4d.walker.state.n].map(Math.round) })))}`);
  say(`coach: ${JSON.stringify(coach && { id: coach.id, name: coach.name, speed: coach.speed })}`);
  if (coach) {
    for (let i = 0; i < 60; i++) {
      const probe = await page.evaluate(() => {
        const api = window.__chicago4d, w = api.walker.state;
        return { target: api.transitRide.target, at: [Math.round(w.e), Math.round(w.n)],
          cars: api.trains1871.boardable(w.e, w.n, 80).map((c) => `${c.id}@${Math.round(Math.hypot(c.e - w.e, c.n - w.n))}m v${c.speed.toFixed(1)}`) };
      });
      if (i % 3 === 0 || probe.target) say(`waiting for the train: ${JSON.stringify(probe)}`);
      if (probe.target) { await page.keyboard.press('r'); await wait(300); break; }
      await wait(150);
    }
    // as it comes alongside: R, and Board leads the menu; Enter at once (a picture takes seconds
    // here, longer than a coach takes to pass), and the pictures after
    const m = await state();
    await page.keyboard.press('Enter'); await wait(1500);
    say(`menu: ${JSON.stringify(m)}`);
    const a = await state();
    say(`boarded: ${JSON.stringify(a)}`);
    await wait(10000);
    const b = await state();
    say(`riding (moved ${Math.round(Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]))} m): ${JSON.stringify(b)}`);
    await shot('train-aboard');
  }
  say(`page errors: ${errors.length ? errors.join(' | ') : 'none'}`);
} finally {
  fs.writeFileSync(path.join(out, `${label}-${phone ? 'phone' : 'desktop'}.txt`), lines.join('\n') + '\n');
  await browser.close();
  server.close();
}
