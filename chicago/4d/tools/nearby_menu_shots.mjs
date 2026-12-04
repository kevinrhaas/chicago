#!/usr/bin/env node
// T-3978 (Kevin, 2026-12-03): pictures of the Nearby menu in the real app, for the PR. A
// diagnostic with pictures, not a gate step; tools/check_gamepad.mjs and tools/test_transit_ride.mjs are the gate.
//
//   node tools/nearby_menu_shots.mjs <out-dir> [--year 1904] [--phone] [--label before|after] [--ref origin/dev]
//
// `--ref` serves the app's own files (renderers/web) as that git ref has them, for a "before"
// over the same data and assets. The visitor stands in front of someone out of doors and
// works the menu with the keyboard (R, arrows, Enter, Esc) as a controller's buttons do:
//   open     R pressed: the Nearby list
//   person   the person chosen: their actions
//   ask      Ask a question chosen: the question card
//   back     the question card closed with Esc: where the visitor is left
//   around   (where the list has it) Around you chosen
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
  // Stand near the nearest such person, let the town draw them, then step in front of them.
  await page.evaluate((src) => {
    const ok = new Function('a', `return (${src})(a)`);
    const api = window.__chicago4d, w = api.walker.state;
    const a = api.humans.actors.filter(ok).sort((x, y) => Math.hypot(x.e - w.e, x.n - w.n) - Math.hypot(y.e - w.e, y.n - w.n))[0];
    if (a) api.walker.teleport({ local_e: a.e + 6, local_n: a.n + 6 });
  }, ok.toString());
  await wait(8000);
  const who = await page.evaluate((src) => {
    const ok = new Function('a', `return (${src})(a)`);
    const api = window.__chicago4d, w = api.walker.state;
    const a = api.humans.actors.filter((x) => ok(x) && x.inRange).sort((x, y) => Math.hypot(x.e - w.e, x.n - w.n) - Math.hypot(y.e - w.e, y.n - w.n))[0];
    if (!a) return null;
    const h = (a.heading ?? 0) * Math.PI / 180;
    api.walker.teleport({ local_e: a.e + Math.sin(h) * 1.6, local_n: a.n + Math.cos(h) * 1.6, yaw_deg: ((a.heading ?? 0) + 180) % 360, pitch_deg: 0 });
    api.days?.attend?.(a.id); // hold them for the pictures
    return { id: a.personId, name: a.person?.name ?? a.label ?? a.personId };
  }, ok.toString());
  say(`facing ${JSON.stringify(who)}`);
  await wait(2500);
  await page.evaluate(() => { document.activeElement?.blur?.(); document.querySelector('canvas')?.focus?.(); });
  const state = () => page.evaluate(() => {
    const api = window.__chicago4d, a = document.activeElement;
    const menu = document.querySelector('.nearby-menu');
    return { navigator: api.navigator?.app ?? null, level: api.navigator?.level ?? null,
      menu: !!menu && (menu.checkVisibility?.() ?? true), menuIn: menu?.parentElement?.id ?? null,
      title: menu?.querySelector('h2, .nearby-title')?.textContent ?? null,
      rows: [...(menu?.querySelectorAll('[data-choice]') ?? [])].map((b) => b.textContent.trim().replace(/\s+/g, ' ')),
      focus: a ? `${a.tagName.toLowerCase()}${a.id ? '#' + a.id : ''}${a.dataset?.choice ? '[' + a.dataset.choice + ']' : ''}` : null,
      card: [...document.querySelectorAll('.tale-card')].some((c) => !c.hidden),
      reading: api.nearbyMenu?.reading ?? null, depth: api.nearbyMenu?.depth ?? null };
  });
  const choose = async (pick) => {
    const found = await page.evaluate((pick) => {
      const rows = [...document.querySelectorAll('.nearby-menu [data-choice]')];
      const b = rows.find((r) => r.dataset.choice === pick || r.dataset.choice.endsWith('/' + pick)) ?? rows.find((r) => r.textContent.includes(pick));
      if (!b) return false;
      b.focus(); return true;
    }, pick);
    if (!found) { say(`no row ${pick}`); return false; }
    await page.keyboard.press('Enter');
    await wait(1500);
    return true;
  };

  const look = await page.evaluate(() => {
    const api = window.__chicago4d;
    if (!api.nearbyLook) return null;
    const t = performance.now(); const seen = api.nearbyLook(); return { ms: Math.round(performance.now() - t), seen };
  });
  if (look) say(`look round: ${look.ms} ms, ${look.seen.length} hits: ${JSON.stringify(look.seen.filter((x) => x.d <= 45).map((x) => `${x.layer ?? x.kind}:${x.title}@${x.d}`))}`);
  await page.keyboard.press('r');
  await wait(2000);
  say(`open: ${JSON.stringify(await state())}`);
  say(`look state: ${JSON.stringify(await page.evaluate(() => window.__chicago4d.nearbyLookState?.()))}`);
  await shot('open');
  if (who && await choose(who.name)) {
    say(`person: ${JSON.stringify(await state())}`);
    await shot('person');
    if (await choose('examine')) {
      await wait(3000);
      say(`examine: ${JSON.stringify(await state())}`);
      await shot('examine');
      await page.keyboard.press('Escape');
      await wait(1500);
      say(`examine back: ${JSON.stringify(await state())}`);
    }
    if (await choose('ask')) {
      await page.waitForFunction(() => [...document.querySelectorAll('.tale-card')].some((c) => !c.hidden), null, { timeout: 60_000, polling: 500 }).catch(() => {});
      await wait(800);
      say(`ask: ${JSON.stringify(await state())}`);
      await shot('ask');
      const fold = page.locator('.ask-card .tale-fold');
      if (!phone && await fold.count()) {
        const head = await page.locator('.ask-card .tale-who').boundingBox();
        await page.mouse.move(head.x + 20, head.y + 6);
        await page.mouse.down();
        await page.mouse.move(head.x - 260, head.y + 150, { steps: 8 });
        await page.mouse.up();
        await wait(400);
        await shot('ask-moved');
        await fold.click(); await wait(400);
        await shot('ask-folded');
        await fold.click(); await wait(300);
        await page.locator('.ask-card .ask-q').first().focus();
      }
      await page.keyboard.press('Enter');
      await wait(1500);
      await shot('answer');
      await page.keyboard.press('Escape');
      await wait(1500);
      say(`back: ${JSON.stringify(await state())}`);
      await shot('back');
      if (await choose('greet')) {
        await page.waitForFunction(() => window.__chicago4d.nearbyMenu?.reading, null, { timeout: 20_000, polling: 250 }).catch(() => {});
        await wait(1500);
        say(`greet: ${JSON.stringify(await state())}`);
        await shot('greet');
        await page.keyboard.press('Escape'); await wait(800);
        say(`greet card put away: ${JSON.stringify(await state())}`);
        await shot('greet-back');
      }
    }
  }
  const s = await state();
  if (s.menu) {
    for (let i = 0; i < 4 && (await state()).title !== 'Nearby'; i++) { await page.keyboard.press('Escape'); await wait(700); }
    say(`before around: ${JSON.stringify(await state())} look ${JSON.stringify(await page.evaluate(() => window.__chicago4d.nearbyLookState?.()))}`);
    if (await choose('around')) {
      say(`around: ${JSON.stringify(await state())}`);
      await shot('around');
    }
  }
  say(`page errors: ${errors.length ? errors.join(' | ') : 'none'}`);
} finally {
  fs.writeFileSync(path.join(out, `${label}-${phone ? 'phone' : 'desktop'}.txt`), lines.join('\n') + '\n');
  await browser.close();
  server.close();
}
