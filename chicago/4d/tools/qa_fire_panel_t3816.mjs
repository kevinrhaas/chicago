#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// The owner, 2026-11-29, in the Great Fire's free roam:
//   - "i think u was confused by the run hold button, like pause play is more intuitive and the plus
//     minus changes the time ... would be nice to have a 'the fire will burn through the city in xx
//     mins'": the panel's play / pause sign, the quarter hours beside the time, the burn-through line;
//     and, on Taylor Street at 10:12 told the fire comes in about 10 minutes, it comes when it says;
//   - "you say the fire is not near you ... but that does look like fire": beside a heap of goods
//     burning on the old cemetery at 6:45 on the Monday, said so, and the heap's scorch not white;
//   - "numbers hovering in the air?" / "the house numbers stand out...too much": DeKoven Street's
//     numbers go with their houses, and by night a standing house's number does not glow.
//   QA_OUT=/tmp/fpanel node tools/qa_fire_panel_t3816.mjs        (QA_DESKTOP=1 for 1280 x 800)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const site = process.env.SMOKE_ROOT ? path.resolve(root, process.env.SMOKE_ROOT) : root;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'fire-panel-3816');
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP;
const fire = JSON.parse(fs.readFileSync(path.join(root, 'data/fire/1871.json'), 'utf8'));
const heaps = fire.goods.find((g) => g.id === 'old_cemetery_goods').local_heaps.map(([e, n]) => ({ e, n }));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream' };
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
const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: !desktop, hasTouch: !desktop });
const page = await context.newPage(); page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const tag = desktop ? 'desktop' : 'phone';
const fail = [];
const frames = (n) => page.evaluate((n) => { const a = window.__chicago4d; for (let i = 0; i < n; i++) a.step(); }, n);
const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
const play = async (rounds) => { for (let i = 0; i < rounds; i++) { await frames(4); await settle(250); } };
const shot = async (name) => { const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 86 }); console.log('  wrote', file); };
const panel = () => page.evaluate(() => {
  const b = document.querySelector('.fire-clock');
  const pl = b?.querySelector('.fire-clock-body .fire-clock-play');
  return { time: b?.querySelector('.fire-clock-time')?.textContent ?? null, line: b?.querySelector('.fire-clock-line')?.textContent ?? null,
    through: b?.querySelector('.fire-clock-through')?.textContent ?? null, running: b?.dataset.running ?? null,
    play: pl ? { label: pl.getAttribute('aria-label'), shape: pl.dataset.shape, svg: !!pl.querySelector('svg'), text: pl.textContent.trim() } : null,
    stepsBesideTime: [...(b?.querySelectorAll('.fire-clock-when .fire-clock-step') ?? [])].map((x) => x.textContent) };
});
// Stand at (e, n) facing (te, tn), the fire clock at `iso`, held.
async function standAt(e, n, te, tn, iso) {
  await page.evaluate(async ({ e, n, te, tn, iso }) => {
    const a = window.__chicago4d, yaw = ((Math.atan2(te - e, tn - n) * 180) / Math.PI + 360) % 360;
    a.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: -6 });
    await a.fireRoam.open({ at: iso, rate: 0 });
    a.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: -6 });
  }, { e, n, te, tn, iso });
  await page.waitForSelector('.fire-clock', { timeout: 300000 });
  await play(6);
  await page.evaluate(() => window.__chicago4d.fire.warm(8));
}
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 900000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await page.click('#welcome-fire');
  await page.waitForSelector('.fire-clock', { timeout: 300000 });
  const barn = await page.evaluate(() => ({ e: window.__chicago4d.walker.state.e, n: window.__chicago4d.walker.state.n }));
  // 1. The panel: running as it opens (real time), held, then running at a quarter hour a second.
  let p = await panel();
  console.log('  panel as it opens:', JSON.stringify(p));
  if (p.running !== 'yes' || p.play?.shape !== 'pause') fail.push(`opening: not running with the pause sign (${JSON.stringify(p.play)})`);
  await page.click('.fire-clock-body .fire-clock-play');
  await play(1);
  p = await panel();
  console.log('  panel held:', JSON.stringify(p));
  if (!p.play?.svg || p.play.shape !== 'play' || p.play.text) fail.push(`held: not the play sign (${JSON.stringify(p.play)})`);
  if (p.stepsBesideTime.join(' ') !== '−¼h +¼h') fail.push(`the quarter hours are not beside the time: ${p.stepsBesideTime}`);
  for (let i = 0; i < 4; i++) await page.click('.fire-clock-body .fire-clock-step[aria-label="Faster"]').catch(() => {});
  await page.click('.fire-clock-body .fire-clock-play');
  await play(1);
  p = await panel();
  console.log('  panel running:', JSON.stringify(p));
  if (p.play?.shape !== 'pause' || p.running !== 'yes') fail.push(`running: not the pause sign (${JSON.stringify(p.play)})`);
  if (!/burns through the city in about/.test(p.through ?? '')) fail.push(`no burn-through line: ${p.through}`);
  await shot('1-panel-running');
  await page.click('.fire-clock-body .fire-clock-play');
  // 2. Taylor Street, a block north of the barn, at 10:12: the fire comes when the line says.
  const taylor = { e: barn.e - 30, n: -1880 };
  await standAt(taylor.e, taylor.n, taylor.e + 60, taylor.n - 40, '1871-10-08T22:12');
  p = await panel();
  const eta = Number((p.line ?? '').match(/in about (\d+) minutes/)?.[1] ?? NaN);
  const front = await page.evaluate(({ e, n }) => window.__chicago4d.fire.stateAt(e, n), taylor);
  console.log('  Taylor Street:', JSON.stringify({ p, front }));
  if (Number.isFinite(eta) && Math.abs(eta - front.minutesToFront) > 1.5) fail.push(`Taylor: the line says ${eta} min, the fire map ${front.minutesToFront}`);
  if (Number.isFinite(front.minutesToFront) && front.minutesToFront > 0) {
    const after = await page.evaluate(async ({ iso }) => { await window.__chicago4d.fire.set(iso, { rate: 0, light: false }); return true; },
      { iso: new Date(Date.UTC(1871, 9, 8, 22, 12 + Math.ceil(front.minutesToFront) + 6)).toISOString().slice(0, 16) });
    await play(4);
    const p2 = await panel();
    console.log('  Taylor Street, after:', JSON.stringify(p2), after);
    if (/reaches you in/.test(p2.line ?? '')) fail.push(`Taylor: the fire not come when it said: ${p2.line}`);
  }
  // 3. The old cemetery at 6:45 on the Monday, beside a heap alight.
  await standAt(heaps[0].e + 8, heaps[0].n - 8, heaps[0].e, heaps[0].n, '1871-10-09T18:45');
  const alight = await page.evaluate((hs) => hs.map((h) => window.__chicago4d.fire.goodsAlightNear(h.e, h.n)), heaps);
  const k = alight.findIndex((d) => d === 0);
  console.log('  heaps alight at 6:45:', alight.filter((d) => d === 0).length);
  if (k < 0) fail.push('no heap alight on the old cemetery at 6:45 pm');
  else {
    const h = heaps[k];
    await standAt(h.e + 7, h.n - 7, h.e, h.n, '1871-10-09T18:45');
    p = await panel();
    console.log('  the cemetery:', JSON.stringify(p.line));
    if (!/goods are burning/.test(p.line ?? '')) fail.push(`cemetery: the line says "${p.line}"`);
    await shot('2-cemetery-heap');
    // The ground about it, looked down on: its scorch dark, not white.
    await page.evaluate(({ e, n }) => { const a = window.__chicago4d; a.walker.teleport({ local_e: e + 5, local_n: n - 5, yaw_deg: 315, pitch_deg: -35 }); }, h);
    await play(3);
    await shot('2b-cemetery-ground');
  }
  // 4. DeKoven Street's numbers: by night before the fire (no glow), and gone with their houses.
  const doors = await page.evaluate(() => {
    const a = window.__chicago4d, out = [];
    for (const r of a.houseNumbers?.doc?.numbers ?? []) {
      const m = a.buildings?.matrixOf(r.structure);
      if (!m) continue;
      const el = m.elements, [x, y, z] = r.at, [nx, , nz] = r.normal;
      const wx = el[0] * x + el[4] * y + el[8] * z + el[12], wz = el[2] * x + el[6] * y + el[10] * z + el[14];
      const dx = el[0] * nx + el[8] * nz, dz = el[2] * nx + el[10] * nz, L = Math.hypot(dx, dz) || 1;
      out.push({ number: r.number, structure: r.structure, e: wx, n: -wz, fe: dx / L, fn: -dz / L });
    }
    return out;
  });
  console.log('  numbered doors:', JSON.stringify(doors.map((d) => d.number)));
  const d134 = doors.find((d) => d.number === '134') ?? doors[0];
  if (!d134) fail.push('no numbered door');
  else {
    await standAt(d134.e + d134.fe * 5, d134.n + d134.fn * 5, d134.e, d134.n, '1871-10-08T20:50');
    const glow = await page.evaluate(() => window.__chicago4d.houseNumbers?.mesh?.material?.emissiveIntensity);
    console.log('  134 by night, the figures\' own light:', glow);
    if (!(glow < 0.02)) fail.push(`by night the figures still glow: ${glow}`);
    await shot('3-number-by-night');
    await standAt(d134.e + d134.fe * 14, d134.n + d134.fn * 14, d134.e, d134.n, '1871-10-09T19:37');
    // Kevin saw 133 and 135 hanging over their ashes; the O'Learys' cottage (137) was spared
    // (data/fire/1871.json `spared`) and keeps its number.
    const gone = await page.evaluate(() => window.__chicago4d.houseNumbers?.census?.goneIds ?? null);
    console.log('  numbers gone at 7:37 pm Monday:', JSON.stringify(gone), 'of', doors.length);
    for (const id of ['forbes_cottage_1871', 'dalton_cottage_1871']) if (!gone?.includes(id)) fail.push(`after the fire ${id}'s number still drawn`);
    if (gone?.includes('oleary_cottage_1871')) fail.push('the spared O\'Leary cottage lost its number');
    await shot('4-dekoven-burnt');
  }
  await page.click('.fire-clock-leave');
  await play(2);
  const back = await page.evaluate(() => window.__chicago4d.houseNumbers?.census?.gone ?? null);
  if (back !== 0) fail.push(`Leave did not put the numbers back: ${back}`);
} catch (e) { errors.push(String(e)); }
await browser.close(); server.close();
const bad = [...fail, ...errors];
fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify({ fail, errors }, null, 2));
console.log(bad.length ? `FAIL ${tag}\n  ${bad.slice(0, 6).join('\n  ')}` : `PASS ${tag}`);
process.exit(bad.length ? 1 : 0);
