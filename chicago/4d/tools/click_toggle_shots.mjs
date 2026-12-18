#!/usr/bin/env node
// T-3553 (Kevin, 2026-12-11: "when you go up to a person and click to interact and you get their
// menu ... you could click on them again and close dismiss that, probably the same with
// everything"): the opener closes what it opened. A diagnostic with pictures, not a gate step;
// tools/test_click_toggle.mjs is the gate.
//
//   node tools/click_toggle_shots.mjs <out-dir> [--year 1904] [--phone] [--label before|after] [--ref origin/dev]
//
// `--ref` serves the app's own files (renderers/web) as that git ref has them, for a "before".
// The visitor stands in front of someone out of doors and, for each opener, opens and then
// uses the same opener again, printing what is up after each:
//   person-card   a click on the person, then the same click again
//   person-menu   a click on the person + Interact (their page), then a click on them again
//   interact-key  the Interact key (pill) pressed, then pressed again
//   building      a click on a building, then the same click again
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');

const argv = process.argv.slice(2);
const flag = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const out = path.resolve(argv.find((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--')) ?? '/tmp/nearby-menu');
const year = flag('--year') ?? '1904';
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
  await page.evaluate((src) => {
    const ok = new Function('a', `return (${src})(a)`);
    const api = window.__chicago4d, w = api.walker.state;
    const a = api.humans.actors.filter(ok).sort((x, y) => Math.hypot(x.e - w.e, x.n - w.n) - Math.hypot(y.e - w.e, y.n - w.n))[0];
    if (a) api.walker.teleport({ local_e: a.e + 6, local_n: a.n + 6 });
  }, ok.toString());
  await wait(8000);
  // Stand 2.6 m in front of them, looking at their chest, and hold them there.
  const face = () => page.evaluate((src) => {
    const ok = new Function('a', `return (${src})(a)`);
    const api = window.__chicago4d, w = api.walker.state;
    const a = (window.__toggleWho && api.humans.actors.find((x) => x.id === window.__toggleWho))
      ?? api.humans.actors.filter((x) => ok(x) && x.inRange).sort((x, y) => Math.hypot(x.e - w.e, x.n - w.n) - Math.hypot(y.e - w.e, y.n - w.n))[0];
    if (!a) return null;
    window.__toggleWho = a.id;
    api.days?.attend?.(a.id);
    const h = (a.heading ?? 0) * Math.PI / 180;
    const e = a.e + Math.sin(h) * 2.6, n = a.n + Math.cos(h) * 2.6;
    // looking straight at them (compass bearing: east = sin, north = cos), a little down to the chest
    const yaw = ((Math.atan2(a.e - e, a.n - n) * 180 / Math.PI) + 360) % 360;
    api.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: -9 });
    return { id: a.id, personId: a.personId, name: a.person?.name ?? a.label ?? a.personId };
  }, ok.toString());
  const aimed = () => page.evaluate(() => {
    const api = window.__chicago4d;
    const f = api.humans?.pickAt?.({ x: 0, y: 0 }, api.camera);
    return f ? (f.person?.name ?? f.personId ?? 'someone') : null;
  });
  const who = await face();
  say(`facing ${JSON.stringify(who)}`);
  await wait(2500);
  await face(); await wait(1500);
  say(`crosshair on: ${await aimed()}`);
  const canvasFocus = () => page.evaluate(() => { document.activeElement?.blur?.(); document.querySelector('canvas')?.focus?.(); });
  await canvasFocus();
  const state = () => page.evaluate(() => {
    const api = window.__chicago4d;
    const vis = (n) => !!n && (n.checkVisibility?.() ?? n.offsetParent !== null);
    const menu = document.querySelector('#nearby-panel .nearby-menu');
    const person = [...document.querySelectorAll('.insp-person-card[data-person-id]')].find(vis);
    return { nav: `${api.navigator?.app ?? '-'}@${api.navigator?.level ?? '-'}`,
      menu: vis(menu) ? (menu.querySelector('.nearby-title')?.textContent ?? '?') : null,
      card: person?.dataset.personId ?? (vis(document.querySelector('.people-card-name')) ? 'people-tab' : null),
      popup: vis(document.querySelector('#popup:not([hidden]), .popup:not([hidden])')),
      key: document.getElementById('btn-interact')?.textContent.trim().replace(/\s+/g, ' ') ?? null,
      locked: !!document.pointerLockElement };
  });
  // A click as a visitor makes it: under the crosshair with the pointer locked (the pointerlock
  // backend's mousedown), or (`free`) with the mouse free, on the canvas where they stand.
  const lockedClick = () => page.evaluate(() => { const i = window.__chicago4d.intent; i.interactPoint = null; i.interactSource = 'point'; i.interact = true; });
  const freeClick = async () => {
    const box = await page.locator('canvas').first().boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  const tap = () => page.evaluate(() => { const i = window.__chicago4d.intent; i.interactPoint = { x: 0, y: 0 }; i.interactSource = 'touch'; i.interact = true; });
  const unlock = () => page.evaluate(() => document.exitPointerLock?.());
  const reset = async () => {
    await unlock();
    await page.evaluate(() => { const api = window.__chicago4d; if (api.nearbyMenu?.active) api.nearbyMenu.close(); api.popup?.close?.(); const nav = api.navigator; if (nav?.level > 0) nav.closeApp?.(); nav?.dock?.(); });
    await page.keyboard.press('Escape'); await wait(400); await page.keyboard.press('Escape');
    await wait(1200); await face(); await wait(1500); await canvasFocus();
  };
  const step = async (name, act, pic = true) => {
    page.setDefaultTimeout(20_000); await act(); await wait(5000); say(`${name}: ${JSON.stringify(await state())}`); if (pic) await shot(name); };
  const first = phone ? tap : lockedClick;
  const again = phone ? tap : freeClick;

  // 1. A click on the person, then the same click again.
  await step('start', async () => {});
  await step('person-card-open', first);
  await step('person-card-again', again);
  if (!phone) { await reset(); await step('person-card-open-2', first, false); await step('person-card-again-locked', lockedClick, false); }
  // 2. Their page on the Interact key, then a click on them again.
  await reset();
  await step('person-pick', first, false);
  await page.evaluate(() => { const api = window.__chicago4d, nav = api.navigator; if (nav?.level > 0) nav.closeApp?.(); nav?.dock?.(); });
  await wait(800); await canvasFocus();
  await unlock();
  await step('person-menu-open', () => page.evaluate(() => document.getElementById('btn-interact')?.click()));
  await step('person-menu-again', again);
  // 3. The Interact key, then the key again.
  await reset();
  await step('interact-key-open', () => page.evaluate(() => document.getElementById('btn-interact')?.click()), false);
  await unlock();
  await step('interact-key-again', () => page.evaluate(() => document.getElementById('btn-interact')?.click()), false);
  if (!phone) {
    await canvasFocus();
    await step('r-open', () => page.keyboard.press('r'), false);
    await step('r-again', () => page.keyboard.press('r'), false);
  }
  // 4. A building: turn round to the nearest house front, click it, then again.
  await reset();
  // over their head, at whatever building stands behind them
  await page.evaluate(() => { const api = window.__chicago4d, w = api.walker.state; api.walker.teleport({ local_e: w.e, local_n: w.n, yaw_deg: api.walker.bearingDeg, pitch_deg: 14 }); });
  await wait(2000);
  await step('building-open', first);
  await step('building-again', again);
  say(`page errors: ${errors.length ? errors.join(' | ') : 'none'}`);
} finally {
  fs.writeFileSync(path.join(out, `${label}-${phone ? 'phone' : 'desktop'}.txt`), lines.join('\n') + '\n');
  await browser.close();
  server.close();
}
