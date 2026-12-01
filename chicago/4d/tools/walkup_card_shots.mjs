#!/usr/bin/env node
// Kevin, 2026-11-30 (iPhone, 1812 dev preview): "I was on settings someone walked in frame
// their card came up but i can't swipe to exit". Pictures of the walked-into person card on
// a phone (390x780), in the real app, for the PR. A diagnostic with pictures, not a gate
// step; tools/test_walkup_card.mjs is the gate.
//
//   node tools/walkup_card_shots.mjs <out-dir> [--year 1812] [--label before|after] [--ref origin/dev]
//
// `--ref` serves the app's own files (renderers/web) as that git ref has them, for a
// "before" over the same data and assets.
//
// Three scenes, each a still and a line of what the page says:
//   settings  Settings is open in the Navigator and the visitor walks up to someone.
//   docked    the Navigator is docked and the visitor walks up to someone: the card shows.
//   swipe     that card, swiped down with a finger (CDP touches).
//   close     walked up again, the card's own close key tapped.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');

const argv = process.argv.slice(2);
const flag = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const out = path.resolve(argv.find((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--')) ?? '/tmp/walkup-card');
const year = flag('--year') ?? '1812';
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
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(300_000);
  await page.goto(`${origin}/renderers/web/index.html?year=${year}`);
  await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 900_000, polling: 1000 });
  await page.waitForFunction(async () => {
    const w = window.__chicago4d.welcome;
    if (w?.state !== 'world') await w?.enter?.('spawn');
    return window.__chicago4d.welcome?.state === 'world';
  }, null, { timeout: 120_000, polling: 1000 });
  // The arrival screen's Free roam, as a visitor's thumb takes it.
  await page.waitForFunction(() => {
    const w = document.getElementById('welcome');
    const up = w && !w.hidden && (w.checkVisibility?.() ?? true);
    if (up) document.getElementById('home-roam')?.click();
    return !up && !document.getElementById('gate')?.checkVisibility?.();
  }, null, { timeout: 120_000, polling: 1500 }).catch(() => {});
  await page.waitForTimeout(3000);
  await page.evaluate(() => document.exitPointerLock?.());
  const wait = (ms) => page.waitForTimeout(ms);
  // Someone who opens a card, out of doors and in the town's reach: stand 1.2 m in front of them, facing them.
  // First stand 8 m off the nearest such person out of doors, so the town draws them.
  const nearPerson = () => page.evaluate(() => {
    const api = window.__chicago4d;
    const ok = (a) => a.instance?.interaction?.opens === 'resident_card' && a.identity?.kind === 'person' && !a.jauntHost && !a.indoors && !a.disposed;
    const w = api.walker.state;
    const a = api.humans.actors.filter(ok).sort((x, y) => Math.hypot(x.e - w.e, x.n - w.n) - Math.hypot(y.e - w.e, y.n - w.n))[0];
    if (a) api.walker.teleport({ local_e: a.e + 8, local_n: a.n + 8 });
    const all = api.humans?.actors ?? [];
    const near = (x) => x && ({ id: x.personId, d: Math.round(Math.hypot(x.e - api.walker.state.e, x.n - api.walker.state.n)), visible: x.root?.visible, inRange: x.inRange, indoors: x.indoors, lod: x.lod });
    return { candidates: all.filter(ok).length, actors: all.length,
      opens: [...new Set(all.map((x) => x.instance?.interaction?.opens))].join(','), kinds: [...new Set(all.map((x) => x.identity?.kind))].join(','), nearest: near(a), welcome: api.welcome?.state, walker: [Math.round(api.walker.state.e), Math.round(api.walker.state.n)] };
  });
  const walkUp = async () => { say(`near: ${JSON.stringify(await nearPerson())}`); await wait(8000); return page.evaluate(() => {
    const api = window.__chicago4d;
    const ok = (a) => a.instance?.interaction?.opens === 'resident_card' && a.identity?.kind === 'person' && !a.jauntHost
      && a.inRange && !a.indoors && !a.disposed;
    const w = api.walker.state;
    const a = api.humans.actors.filter(ok).sort((x, y) => Math.hypot(x.e - w.e, x.n - w.n) - Math.hypot(y.e - w.e, y.n - w.n))[0];
    if (!a) {
      const all = api.humans.actors.filter((x) => x.instance?.interaction?.opens === 'resident_card' && !x.indoors)
        .sort((x, y) => Math.hypot(x.e - w.e, x.n - w.n) - Math.hypot(y.e - w.e, y.n - w.n)).slice(0, 3);
      return { name: null, why: all.map((x) => ({ id: x.personId, d: Math.round(Math.hypot(x.e - w.e, x.n - w.n)), visible: x.root?.visible, inRange: x.inRange, host: !!x.jauntHost, kind: x.identity?.kind })) };
    }
    const h = (a.heading ?? 0) * Math.PI / 180;
    const e = a.e + Math.sin(h) * 1.2, n = a.n + Math.cos(h) * 1.2;
    api.walker.teleport({ local_e: e, local_n: n, yaw_deg: ((a.heading ?? 0) + 180) % 360 });
    return { personId: a.personId, name: a.person?.name ?? a.personId };
  }); };
  const walkAway = () => page.evaluate(() => {
    const api = window.__chicago4d; const w = api.walker.state;
    api.walker.teleport({ local_e: w.e + 40, local_n: w.n + 40 });
  });
  const state = () => page.evaluate(() => {
    const api = window.__chicago4d, nav = api.navigator;
    const vis = (s) => [...document.querySelectorAll(s)].some((n) => n.checkVisibility?.() ?? n.offsetParent !== null);
    return { app: nav?.app ?? null, detent: nav?.detent ?? null, personCard: vis('.insp-person-card'),
      close: vis('[data-walkup-close]'), dialog: !!document.querySelector('dialog[open]') };
  });
  const shot = async (name) => {
    const file = path.join(out, `${label}-${name}.png`);
    await page.screenshot({ path: file, timeout: 240_000 });
    return file;
  };

  // 1. Settings open, someone walked up to.
  await page.evaluate(() => window.__chicago4d.navigator.select('settings', { focus: true }));
  await wait(3000);
  const who1 = await walkUp();
  await wait(6000);
  say(`settings: walked up to ${who1?.name ?? JSON.stringify(who1)} → ${JSON.stringify(await state())}`);
  await shot('settings');

  // 2. Docked, someone walked up to.
  // Walked away from it, then the Navigator put down on Home.
  await walkAway(); await wait(4000);
  await page.evaluate(() => window.__chicago4d.navigator.closeApp());
  await wait(2000);
  const who2 = await walkUp();
  await wait(6000);
  say(`docked: walked up to ${who2?.name} → ${JSON.stringify(await state())}`);
  await shot('docked');

  // 3. The card swiped down by a finger.
  const card = await page.evaluate(() => {
    const n = [...document.querySelectorAll('.insp-person-card')].find((x) => x.checkVisibility?.());
    const r = n?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: Math.max(r.top + 40, 420) } : null;
  });
  if (card) {
    const cdp = await context.newCDPSession(page);
    const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: card.x, y }] });
    await touch('touchStart', card.y);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', card.y + i * 25); await wait(30); }
    await touch('touchEnd', card.y + 200);
    await wait(3000);
  }
  say(`swipe: ${card ? 'swiped down 200 px on the card' : 'no card to swipe'} → ${JSON.stringify(await state())}`);
  await shot('swipe');

  // 4. Walked up again, the close key tapped.
  await walkAway(); await wait(4000);
  const who4 = await walkUp();
  await wait(6000);
  const before = await state();
  const tapped = await page.evaluate(() => {
    const b = [...document.querySelectorAll('[data-walkup-close]')].find((x) => x.checkVisibility?.());
    if (!b) return false;
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (before.personCard) await shot('close-key');
  if (tapped) { await page.touchscreen.tap(tapped.x, tapped.y); await wait(3000); }
  say(`close: walked up to ${who4?.name} → ${JSON.stringify(before)}; ${tapped ? 'tapped the close key' : 'no close key'} → ${JSON.stringify(await state())}`);
  await shot('closed');
  say(`page errors: ${errors.length}${errors.length ? ` — ${errors.slice(0, 3).join(' | ')}` : ''}`);
} finally {
  fs.writeFileSync(path.join(out, `${label}.txt`), `${lines.join('\n')}\n`);
  await browser.close();
  server.close();
}
