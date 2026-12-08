#!/usr/bin/env node
// Kevin 2026-12-07 (thread "Simplify the interact button and selection"): pictures of the
// Interact key and the Nearby menu in the real app, for the PR. A diagnostic, not a gate step;
// tools/test_person_interactions.mjs and tools/check_gamepad.mjs are the gate.
//
//   node tools/interact_key_shots.mjs <out-dir> [--phone] [--label before|after] [--ref origin/dev] [--who "Charles Nelson"]
//
//   horse     beside the saddle horse, nothing else in reach: what the key says
//   menu      the Nearby menu there (R where it opens it; else opened as R would)
//   picked    a person clicked: the key names them
//   page      R on the pick: their own page
//   away      the visitor turned away: the pick let go
//   coachman  Charles Nelson by the Glessner brougham: his page
//   brougham-list / brougham-page  the brougham listed once, its actions on its page
//   settings  Settings › Display (Nearby people)
//   weather   Settings › Show › Weather, in Expert mode
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');

const argv = process.argv.slice(2);
const flag = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const out = path.resolve(argv.find((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--')) ?? '/tmp/interact-key');
const phone = argv.includes('--phone');
const whoName = flag('--who');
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
const say = (s) => console.log(s);
try {
  const context = await browser.newContext(phone
    ? { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(300_000);
  await page.goto(`${origin}/renderers/web/index.html?year=1904`);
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
  };
  const keyState = () => page.evaluate(() => {
    const k = document.getElementById('btn-interact'), c = document.getElementById('btn-interact-clear');
    const menu = document.querySelector('.nearby-menu');
    return { key: k?.hidden ? null : k?.textContent.trim().replace(/\s+/g, ' '), clear: c && !c.hidden ? c.textContent.trim() : null,
      inspect: !!document.getElementById('btn-inspect') && !document.getElementById('btn-inspect').hidden,
      menu: menu ? { title: menu.querySelector('.nearby-title')?.textContent, rows: [...menu.querySelectorAll('[data-choice]')].map((b) => b.textContent.trim().replace(/\s+/g, ' ')) } : null };
  });
  const canvasFocus = () => page.evaluate(() => { document.activeElement?.blur?.(); document.querySelector('canvas')?.focus?.(); });
  // 1. The saddle horse, alone in reach.
  await page.waitForFunction(() => window.__chicago4d.riding?.horses?.some((h) => h.built), null, { timeout: 180_000, polling: 1000 }).catch(() => {});
  const horse = await page.evaluate(() => {
    const api = window.__chicago4d, h = api.riding?.horses?.find((x) => x.built) ?? api.riding?.horses?.[0];
    if (!h) return null;
    const [e, n] = h.thing.at;
    api.walker.teleport({ local_e: e + 1.6, local_n: n - 1.6, yaw_deg: 315, pitch_deg: -12 });
    return { name: h.thing.name, e, n };
  });
  say(`horse ${JSON.stringify(horse)}`);
  await wait(5000); await canvasFocus();
  say(`horse key: ${JSON.stringify(await keyState())}`);
  await shot('horse');
  // 2. The Nearby menu there, as R opens it when more than one thing is about.
  await page.evaluate(() => window.__chicago4d.nearbyMenu.open());
  await wait(3500);
  say(`menu: ${JSON.stringify(await keyState())}`);
  await shot('menu');
  await page.evaluate(() => window.__chicago4d.nearbyMenu.close());
  await wait(800);
  // 3. A person picked by a click.
  const who = await page.evaluate((whoName) => {
    const api = window.__chicago4d, w = api.walker.state;
    const ok = (a) => (whoName ? a.person?.name === whoName : a.instance?.interaction?.opens === 'resident_card') && a.identity?.kind === 'person' && !a.jauntHost && !a.indoors && !a.disposed;
    const a = api.humans.actors.filter(ok).sort((x, y) => Math.hypot(x.e - w.e, x.n - w.n) - Math.hypot(y.e - w.e, y.n - w.n))[0];
    if (!a) return null;
    api.walker.teleport({ local_e: a.e + 6, local_n: a.n + 6 });
    return a.id;
  }, whoName);
  await wait(6000);
  const picked = await page.evaluate((id) => {
    const api = window.__chicago4d;
    const a = api.humans.actors.find((x) => x.id === id && x.inRange) ?? api.humans.actors.find((x) => x.id === id);
    if (!a) return null;
    const h = (a.heading ?? 0) * Math.PI / 180;
    api.walker.teleport({ local_e: a.e + Math.sin(h) * 3, local_n: a.n + Math.cos(h) * 3, yaw_deg: ((a.heading ?? 0) + 180) % 360, pitch_deg: -4 });
    api.days?.attend?.(a.id);
    return { id: a.id, name: a.person?.name ?? a.personId };
  }, who);
  say(`picked ${JSON.stringify(picked)}`);
  say(`their things: ${JSON.stringify(await page.evaluate((id) => {
    const api = window.__chicago4d, ix = api.interactions ?? null;
    return (ix?.list ?? []).filter((t) => t.actor?.id === id).map((t) => ({ id: t.id, actions: ix.actionsOf(t).map((x) => x.id), at: t.at }));
  }, picked?.id))}`);
  await wait(2500);
  await page.evaluate((id) => { const api = window.__chicago4d; const a = api.humans.actors.find((x) => x.id === id); if (a) api.humans.select({ actor: a }); }, picked?.id);
  await wait(2500);
  // The click opens their card in the Navigator; put it away to see the key.
  await page.evaluate(() => { const nav = window.__chicago4d.navigator; if (nav?.level > 0) nav.closeApp?.(); nav?.dock?.(); });
  await wait(1200); await canvasFocus();
  say(`picked key: ${JSON.stringify(await keyState())}`);
  await shot('picked');
  // The outline round them instead of the card (Settings › Display › Show who you picked).
  await page.evaluate(() => { const s = window.__chicago4d.hud?.settings; if (s) s.pickMark = 'person'; });
  await wait(1200);
  say(`parts: ${JSON.stringify(await page.evaluate((id) => {
    const a = window.__chicago4d.humans.actors.find((x) => x.id === id); const out = [];
    a?.root?.traverseVisible?.((o) => { if (!o.isMesh) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); out.push([o.name, +(g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis()).toFixed(3)]); });
    return out.sort((x, y) => y[1] - x[1]);
  }, picked?.id))}`);
  say(`outline: ${JSON.stringify(await page.evaluate(() => ({ s: window.__chicago4d.useOutline?.state?.(), mark: window.__chicago4d.hud?.settings?.pickMark, hud: !!window.__chicago4d.hud })))}`);
  await shot('picked-outline');
  await page.evaluate(() => { const s = window.__chicago4d.hud?.settings; if (s) s.pickMark = 'card'; });
  await wait(600);
  await page.keyboard.press('r');
  await wait(2500);
  say(`page: ${JSON.stringify(await keyState())}`);
  await shot('page');
  await page.keyboard.press('Escape'); await wait(300);
  await page.keyboard.press('Escape'); await wait(800);
  await canvasFocus();
  await page.evaluate((id) => { const api = window.__chicago4d; const a = api.humans.actors.find((x) => x.id === id); if (a) api.humans.select({ actor: a }); }, picked?.id);
  await page.evaluate(() => { const nav = window.__chicago4d.navigator; if (nav?.level > 0) nav.closeApp?.(); nav?.dock?.(); });
  await wait(800);
  await page.evaluate(() => { const api = window.__chicago4d, w = api.walker.state; api.walker.teleport({ local_e: w.e, local_n: w.n, yaw_deg: (api.walker.bearingDeg + 180) % 360, pitch_deg: -4 }); });
  await wait(2500); await canvasFocus();
  say(`away key: ${JSON.stringify(await keyState())}`);
  await shot('away');
  // 3b. Charles Nelson, the Glessners' coachman, drawn by his brougham (Kevin's 2026-12-07 case:
  // his page held only Examine): wait for him to be drawn, stand in front, open his page.
  const coach = await page.evaluate(async () => {
    const api = window.__chicago4d;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const vis = (n) => { for (; n; n = n.parent) if (!n.visible) return false; return true; };
    const pid = 'pa1904_glessner_john_j_c1900_charles_nelson';
    const find = () => (api.humans.actors ?? []).find((x) => x.personId === pid && x.body && vis(x.root));
    let a = null;
    for (let i = 0; i < 40 && !a; i++) {
      const any = (api.humans.actors ?? []).find((x) => x.personId === pid);
      if (any && i % 5 === 0) api.walker.teleport({ local_e: any.e + 8, local_n: any.n + 8 });
      await sleep(3000); a = find();
    }
    if (!a) return null;
    const v = new a.root.position.constructor(); a.root.getWorldPosition(v);
    api.walker.teleport({ local_e: v.x + 2.5, local_n: -v.z, yaw_deg: 270, pitch_deg: -6 });
    await sleep(3500);
    api.nearbyMenu.open(); await sleep(3000);
    const row = [...document.querySelectorAll('.nearby-menu [data-choice]')].find((b) => b.textContent.includes('Charles'));
    row?.click(); await sleep(1500);
    return [...document.querySelectorAll('.nearby-menu [data-choice]')].map((b) => b.textContent.trim().replace(/\s+/g, ' '));
  });
  say(`coachman page: ${JSON.stringify(coach)}`);
  await shot('coachman');
  await page.evaluate(() => window.__chicago4d.nearbyMenu.close());
  await wait(600);
  // 3c. The brougham beside him (Kevin 2026-12-07, "these seem duplicative"): listed once, its
  // door on its own page with its other actions, the long ones read whole.
  const brougham = await page.evaluate(async () => {
    const api = window.__chicago4d;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const rows = () => [...document.querySelectorAll('.nearby-menu [data-choice]')].map((b) => b.textContent.trim().replace(/\s+/g, ' '));
    const car = (api.interactions?.list ?? []).find((t) => /brougham/i.test(t.name ?? '') && t.at);
    if (car) { api.walker.teleport({ local_e: car.at[0] + 1.6, local_n: car.at[1], yaw_deg: 270, pitch_deg: -6 }); await sleep(3000); }
    api.nearbyMenu.open(); await sleep(3000);
    const list = rows();
    return { car: car?.name ?? null, list };
  });
  say(`brougham list: ${JSON.stringify(brougham)}`);
  await shot('brougham-list');
  const broughamPage = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const row = [...document.querySelectorAll('.nearby-menu [data-choice]')].find((b) => /brougham/i.test(b.textContent));
    row?.click(); await sleep(1500);
    return [...document.querySelectorAll('.nearby-menu [data-choice]')].map((b) => b.textContent.trim().replace(/\s+/g, ' '));
  });
  say(`brougham page: ${JSON.stringify(broughamPage)}`);
  await shot('brougham-page');
  await page.evaluate(() => window.__chicago4d.nearbyMenu.close());
  await wait(600);
  // 4. Settings.
  const openSettings = async (tab) => {
    await page.evaluate(async (tab) => {
      const nav = window.__chicago4d.navigator ?? window.__chicago4d.navigatorUi;
      await nav?.select?.('settings', { focus: true });
      document.getElementById(`set-tab-${tab}`)?.click();
    }, tab);
    await wait(1500);
  };
  await openSettings('display');
  await page.evaluate(() => document.getElementById('s-walkup-cards')?.scrollIntoView({ block: 'center' }));
  await wait(600);
  say(`settings rows: ${JSON.stringify(await page.evaluate(() => ['s-walkup-cards', 's-name-cards', 's-use-outline', 's-clouds'].map((id) => [id, !!document.getElementById(id)?.checkVisibility?.()])))}`);
  await shot('settings');
  await page.evaluate(() => { localStorage.setItem('chicago4d.researcher', '1'); document.documentElement.setAttribute('data-researcher-mode', ''); });
  await openSettings('show');
  await page.evaluate(() => document.getElementById('s-clouds')?.scrollIntoView({ block: 'center' }));
  await wait(600);
  say(`expert rows: ${JSON.stringify(await page.evaluate(() => ['s-clouds', 's-weather-falling', 'row-name-card-grades'].map((id) => [id, !!document.getElementById(id)?.checkVisibility?.()])))}`);
  await shot('weather');
  say(`page errors: ${errors.length} ${JSON.stringify(errors.slice(0, 5))}`);
} finally {
  await browser.close();
  server.close();
}
