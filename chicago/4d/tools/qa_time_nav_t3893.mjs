#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-3893 — the time navigator, driven as a visitor does it: the year chip's reading, a tap that
// opens the panel, Run at a minute a second (the chip's tag, the sky relit), Hold, a named hour,
// the four appearances, then (QA_YEAR=1871) the Great Fire roam's clock in the same panel, and a
// jaunt's stops. Page screenshots at each step. Boots the source tree (or SMOKE_ROOT's site).
//   QA_DESKTOP=1 QA_YEAR=1904 QA_OUT=/tmp/tnav node tools/qa_time_nav_t3893.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'time-nav-3893');
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP, year = process.env.QA_YEAR || '1904';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream',
  '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let p = path.join(site, decodeURIComponent(req.url.split('?')[0]));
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
const context = await browser.newContext({ viewport, deviceScaleFactor: Number(process.env.QA_DPR || 1), isMobile: !desktop, hasTouch: !desktop });
const page = await context.newPage(); page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const tag = `${desktop ? 'desktop' : 'phone'}-${year}`;
const fail = [];
const frames = (n) => page.evaluate((n) => { const a = window.__chicago4d; for (let i = 0; i < n; i++) a.step(); }, n);
const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
const reading = () => page.evaluate(() => {
  const chip = document.getElementById('year-badge'), nav = document.getElementById('time-nav');
  const a = window.__chicago4d;
  const box = (el) => (el ? (({ x, y, width, height }) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(width), h: Math.round(height) }))(el.getBoundingClientRect()) : null);
  return { chip: chip?.textContent.replace(/\s+/g, ' ').trim(), clock: chip?.dataset.clock, label: chip?.getAttribute('aria-label'), expanded: chip?.getAttribute('aria-expanded'),
    open: !!nav && !nav.hidden, mode: nav?.dataset.mode ?? null, well: nav?.querySelector('.tn-well')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
    speed: nav?.querySelector('.tn-speedkey')?.textContent ?? null, sun: a.world?.sunTime ?? a.timeOfDay?.current?.hhmm ?? null, town: a.timeNav?.town ?? null,
    chipBox: box(chip), navBox: box(nav), fits: nav ? nav.getBoundingClientRect().right <= innerWidth && nav.getBoundingClientRect().left >= 0 && nav.getBoundingClientRect().bottom <= innerHeight : null,
    docked: nav ? innerHeight - nav.getBoundingClientRect().bottom < 120 && innerWidth - nav.getBoundingClientRect().right <= 24 : null,
    inJaunt: !!nav?.closest('#jaunt-panel'), hosted: !!nav?.querySelector('.tn-slot .fire-clock'), folded: nav?.dataset.folded ?? null };
});
const shot = async (name) => { const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 86 }); console.log('  wrote', file); };
try {
  const entry = process.env.SMOKE_ROOT ? `/${year}/` : `/renderers/web/index.html?year=${year}`;
  await page.goto(`http://127.0.0.1:${server.address().port}${entry}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 1800000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await page.evaluate(() => {
    window.__chicago4d.welcome.enter('spawn');
    document.exitPointerLock?.();
    document.getElementById('control-help-gotit')?.click();
  });
  for (let i = 0; i < 6; i++) { await frames(3); await settle(300); }
  let r = await reading(); console.log('  chip:', JSON.stringify(r));
  if (!/^\d{4}·\d\d\.\d\d\d{1,2}:\d\d[AP]M/.test(r.chip ?? '')) fail.push(`the chip reads year · date time: ${r.chip}`);
  await shot('1-chip');
  await page.click('#year-badge');
  await page.waitForSelector('#time-nav:not([hidden])', { timeout: 60000 });
  await frames(2); await settle(400);
  r = await reading(); console.log('  open:', JSON.stringify(r));
  if (!r.open || r.mode !== 'town' || r.expanded !== 'true') fail.push(`a tap opens the panel in free roam: ${JSON.stringify(r)}`);
  if (!r.fits) fail.push('the panel fits the screen');
  if (!r.docked) fail.push(`the window is docked at the bottom right: ${JSON.stringify(r.navBox)}`);
  await shot('2-open');
  const picker = page.locator('#time-nav .tn-view-day input');
  if (year === '1893' && (await picker.isVisible() || !await page.locator('#time-nav .tn-fair-date').isVisible()))
    fail.push('the fair keeps its own calendar');
  if (year === '1871') {
    // T-4561. A visitor can go to a game without opening Settings or changing the hour.
    if (await page.locator('html[data-researcher-mode]').count()) fail.push('expected Expert mode off');
    await page.evaluate(() => window.__chicago4d.walker.teleport({ local_e: 1190, local_n: -320, yaw_deg: 180, pitch_deg: 0 }));
    await page.click('#time-nav .tn-name[data-name="afternoon"]');
    await picker.fill('1871-09-29');
    await page.waitForFunction(() => {
      const game = window.__chicago4d.ballGame?.snapshot().plan;
      return game?.id === 'ball:1871-09-29' && game.visitors === 'Boston Red Stockings';
    }, null, { timeout: 60000 });
    r = await reading();
    if (!r.chip.includes('09.29') || r.sun !== '16:00' || await page.inputValue('#s-view-day') !== '1871-09-29'
        || await page.inputValue('#s-season') !== 'fall') fail.push('the clock and Settings should agree on game day at 4 PM');
    await shot('2b-game');
    await picker.fill('1871-09-30');
    await page.waitForFunction(() => !window.__chicago4d.ballGame.snapshot().plan, null, { timeout: 60000 });
    await picker.fill('1872-01-01');
    await page.locator('#time-nav .tn-player .tn-play').focus();
    if (await picker.inputValue() !== '1871-09-30' || await page.inputValue('#s-view-day') !== '1871-09-30')
      fail.push('a date outside the scene year should leave the last valid day in place');

    // T-4890. From another part of town, watch the Fourth of July game with one tap.
    await page.click('#time-nav .tn-name[data-name="morning"]');
    await page.click('#time-nav .tn-player .tn-play');
    if (!(await reading()).town.rate) fail.push('the clock must be running before choosing a game');
    await page.evaluate(async () => {
      const a = window.__chicago4d;
      await a.timeNav.close({ focus: false });
      a.walker.teleport({ local_e: 586, local_n: -399, yaw_deg: 316.7, pitch_deg: 8.5 }); // Court House
      a.openBuilding('white_stockings_ball_grounds_1871');
    });
    const gameLink = page.locator('button[data-game-date="1871-07-04"]');
    await gameLink.waitFor({ state: 'visible', timeout: 60000 });
    if (await page.locator('button[data-game-date]').count() !== 16) fail.push('expected all 16 game dates');
    if (desktop) await gameLink.press('Enter');
    else await gameLink.tap();
    await page.waitForFunction(() => {
      const a = window.__chicago4d, game = a.ballGame?.snapshot().plan;
      return game?.id === 'ball:1871-07-04' && game.visitors === 'Rockford Forest Citys'
        && Math.hypot(a.walker.state.e - 1195, a.walker.state.n + 372) < 8
        && a.timeNav.town.minute === 960 && !a.timeNav.town.rate && a.navigator.app !== 'inspect';
    }, null, { timeout: 60000 });
    if (await page.inputValue('#s-view-day') !== '1871-07-04' || await page.inputValue('#s-season') !== 'summer')
      fail.push('the game link should set the July date and summer');
    await page.evaluate(() => window.__chicago4d.timeNav.open({ focus: false }));
  }
  // QA_SKIP_TOWN: straight on to the jaunt and the fire (a slow software renderer).
  if (!process.env.QA_SKIP_TOWN) {
    // Run at a minute a second.
    await page.click('#time-nav .tn-speedkey');
    await page.click('#time-nav .tn-speedopt[data-rate="60"]');
    await page.click('#time-nav .tn-player .tn-play');
    const before = (await reading()).town.minute;
    for (let i = 0; i < 12; i++) { await frames(4); await settle(400); }
    r = await reading(); console.log('  running:', JSON.stringify(r));
    if (!(r.town.rate === 60) || !(r.town.minute > before) || !/60×/.test(r.chip)) fail.push(`Run moves the clock and the chip says so: ${before} → ${JSON.stringify(r.town)} ${r.chip}`);
    await shot('3-running');
    await page.click('#time-nav .tn-player .tn-play');
    r = await reading();
    if (r.town.rate !== 0) fail.push('Hold stops it');
    // A named hour: Dusk.
    await page.click('#time-nav .tn-name[data-name="dusk"]');
    for (let i = 0; i < 4; i++) { await frames(3); await settle(300); }
    r = await reading(); console.log('  dusk:', JSON.stringify(r));
    await shot('4-dusk');
    // Fold to one line, and open again.
    await page.click('#time-nav .tn-fold');
    await settle(300);
    r = await reading();
    if (r.folded !== 'yes' || !(r.navBox?.h < 90)) fail.push(`▾ folds the window to one line: ${JSON.stringify(r.navBox)}`);
    await shot('4b-folded');
    await page.click('#time-nav .tn-unfold');
    await settle(300);
    for (const [skin, theme] of [['brass', 'dark'], ['worlds-fair', 'light'], ['deep-space', 'dark'], ['control-room', 'dark']]) {
      await page.evaluate(([s, th]) => { document.documentElement.dataset.skin = s; document.documentElement.dataset.theme = th; }, [skin, theme]);
      await frames(2); await settle(300);
      await shot(`5-skin-${skin}`);
    }
  }
  await page.evaluate(() => window.__chicago4d.timeOfDay.set('daytime'));
  if (process.env.QA_JAUNT) {
    await page.keyboard.press('Escape');
    const id = process.env.QA_JAUNT;
    await page.evaluate((id) => window.__chicago4d.jaunts.start(id), id);
    await page.waitForFunction(() => window.__chicago4d.jaunts.state?.phase === 'atStop', null, { timeout: 600000, polling: 500 }).catch(() => {});
    for (let i = 0; i < 6; i++) { await frames(3); await settle(300); }
    await page.evaluate(() => window.__chicago4d.timeNav.open({ focus: false }));
    await settle(600);
    r = await reading(); console.log('  jaunt:', JSON.stringify(r));
    if (r.mode !== 'jaunt' || !/JAUNT/.test(r.chip ?? '') || !r.inJaunt) fail.push(`in a jaunt the window sits in the jaunt's panel: ${JSON.stringify(r)}`);
    if (desktop) {
      const jp = await page.evaluate(() => { const b = document.getElementById('jaunt-panel').getBoundingClientRect(); return { right: innerWidth - b.right, bottom: innerHeight - b.bottom }; });
      if (!(jp.right < 30 && jp.bottom < 40)) fail.push(`a jaunt's panel stands at the bottom right: ${JSON.stringify(jp)}`);
    }
    if (await picker.isVisible()) fail.push('jaunt date is controlled by the stop');
    await shot('6-jaunt');
    await page.click('#time-nav .tn-read');
    await settle(400);
    await shot('6b-jaunt-read');
  }
  if (year === '1871') {
    await page.evaluate(() => window.__chicago4d.timeNav.close({ focus: false }));
    await page.evaluate(() => window.__chicago4d.fireRoam.open({ at: '1871-10-08T21:12', place: 'fire_oleary_barn', rate: 0 }));
    await page.waitForSelector('.fire-clock', { timeout: 900000 });
    for (let i = 0; i < 8; i++) { await frames(3); await settle(300); }
    await page.evaluate(() => window.__chicago4d.timeNav.open({ focus: false }));
    await settle(600);
    r = await reading(); console.log('  fire:', JSON.stringify(r));
    if (r.mode !== 'fire' || r.clock !== 'fire' || !/9:1\dPM/.test(r.chip ?? '') || !r.hosted || !r.docked) fail.push(`in the fire roam the window is the fire clock, its bar inside: ${JSON.stringify(r)}`);
    await page.click('#time-nav .tn-player .tn-skip:last-of-type');
    await settle(800);
    const bar = await page.evaluate(() => document.querySelector('.fire-clock-time')?.textContent);
    r = await reading(); console.log('  +¼h:', bar, JSON.stringify(r.chip));
    if (!/9:2\d|9:3\d/.test(bar ?? '')) fail.push(`+¼h in the navigator moves the fire bar's clock too: ${bar}`);
    if (await picker.isVisible()) fail.push('fire date is controlled by the fire clock');
    await shot('7-fire');
    // The roam check: After the fire asks before it goes.
    await page.click('#time-nav .tn-roam[data-roam="after"]');
    await settle(300);
    const ask = await page.evaluate(() => document.querySelector('#time-nav .tn-confirm:not([hidden])')?.textContent ?? null);
    if (!/Leave The Great Fire, 9:\d\d PM, Sun 8 October 1871\?/.test(ask ?? '') || !/After the fire: 10:00 AM, Wed 11 October 1871/.test(ask ?? '')) fail.push(`the roam check says what is left and where to: ${ask}`);
    await shot('8-roam-check');
    await page.click('#time-nav .tn-confirm-stay');
  }
} catch (e) { fail.push(String(e?.stack ?? e)); }
if (errors.length) fail.push(`page errors: ${errors.join(' | ')}`);
await browser.close(); server.close();
if (fail.length) { console.log(`QA TIME NAV FAIL (${tag})\n - ${fail.join('\n - ')}`); process.exit(1); }
console.log(`QA TIME NAV PASS (${tag})`);
