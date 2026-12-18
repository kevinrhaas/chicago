#!/usr/bin/env node
// T-4153 — the owner's two finds on the first trek (2026-12-11), shot as a visitor meets them:
//  1. walking LaSalle Street on the surface north toward the river, over the tunnel's covered way,
//     he "mysterously dropped into the tunnel": walked here frame by frame with walker.js itself;
//  2. the trek card: the goal said as a task, the goal-reached moment (check, place, line of
//     story, then the next goal marked new) and the list of goals done.
// Boots the source tree. QA_BEFORE=1 serves dev's copy of the files this ticket changes, so the
// BEFORE frames come from the same tree and the same stands.
//   QA_DESKTOP=1 QA_OUT=/tmp/t4153 [QA_BEFORE=1] node tools/qa_trek_goals_t4153.mjs   (phone without QA_DESKTOP)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const before = !!process.env.QA_BEFORE;
const out = process.env.QA_OUT || path.join(os.tmpdir(), 't4153');
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP;
const BASE = process.env.QA_BASE || 'origin/dev';
const CHANGED = ['renderers/web/js/tunnels-1871-walk.js', 'renderers/web/js/tunnels-1871.js', 'renderers/web/js/trek.js', 'renderers/web/js/trek-view.js',
  'renderers/web/js/treks-host.js', 'renderers/web/js/strings/trek.js', 'renderers/web/js/main.js', 'renderers/web/css/trek.css',
  'data/treks/1871.json'];
const prefix = execFileSync('git', ['rev-parse', '--show-prefix'], { cwd: root }).toString().trim();
const old = new Map(before ? CHANGED.map((f) => [`/${f}`, execFileSync('git', ['show', `${BASE}:${prefix}${f}`], { cwd: root, maxBuffer: 1 << 28 })]) : []);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (old.has(url)) { res.writeHead(200, { 'Content-Type': types[path.extname(url)] }); res.end(old.get(url)); return; }
  let p = path.join(root, url);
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
const context = await browser.newContext({ viewport, deviceScaleFactor: desktop ? 1 : 2, isMobile: !desktop, hasTouch: !desktop });
const page = await context.newPage(); page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const tag = `${before ? 'before' : 'after'}-${desktop ? 'desktop' : 'phone'}`;
const frames = (n) => page.evaluate((n) => { const a = window.__chicago4d; for (let i = 0; i < n; i++) a.step(); }, n);
const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
const shot = async (name) => { const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 900000 }); console.log('  wrote', file); };
const state = () => page.evaluate(() => {
  const a = window.__chicago4d, b = document.getElementById('trek-banner');
  return { trek: a.treks?.state ?? null, at: { e: +a.walker.state.e.toFixed(1), n: +a.walker.state.n.toFixed(1), y: +a.walker.state.groundY.toFixed(2) },
    banner: b && !b.hidden ? b.innerText.replace(/\s+/g, ' ').trim() : null };
});
// The card's own timers held while a slow software-GL frame is shot (the moment holds 3.5-9 s live).
const holdTimers = (on) => page.evaluate((on) => {
  if (on) { window.__qaST ??= window.setTimeout; window.setTimeout = (fn, ms, ...r) => window.__qaST(fn, ms >= 3000 ? ms * 1000 : ms, ...r); }
  else if (window.__qaST) window.setTimeout = window.__qaST;
}, on);
const report = { tag, steps: [] };
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 1800000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await page.evaluate(() => { const a = window.__chicago4d; document.getElementById('home-roam')?.click(); document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click(); a.step(); });
  await page.waitForFunction(() => !!window.__chicago4d?.treks && !!window.__chicago4d?.tunnels1871?.walk, null, { timeout: 300000, polling: 1000 });
  await settle(3000); await frames(10);

  // 1. North up LaSalle Street on the street over the covered way, to the river's bank.
  const walked = await page.evaluate(() => {
    const a = window.__chicago4d, w = a.walker;
    const A = [456.5, -252.99], u = [-0.007815, 0.999969];
    const at = (s, x) => [A[0] + u[0] * s - u[1] * x, A[1] + u[1] * s + u[0] * x];
    const [e, n] = at(255, 0);
    w.teleport({ local_e: e, local_n: n, yaw_deg: 0, pitch_deg: -4 });
    const intent = { forward: 1, strafe: 0, yawDelta: 0, pitchDelta: 0, sprint: false, flying: false, clearLook() {} };
    const track = [];
    for (let i = 0; i < 30 * 8; i++) {
      w.update(1 / 30, intent);
      if (i % 15 === 0) track.push([+w.state.n.toFixed(1), +w.state.groundY.toFixed(2)]);
    }
    return { start: w.state.groundY, end: { e: w.state.e, n: w.state.n, y: w.state.groundY }, track, lowest: Math.min(...track.map((t) => t[1])) };
  });
  console.log('  walk', JSON.stringify(walked));
  report.steps.push({ step: 'walk north on LaSalle over the covered way', ...walked });
  for (let i = 0; i < 4; i++) { await frames(20); await settle(300); }
  await shot('1-lasalle-walk-to-the-river');

  // 2. A far trek, walked to: the card says how to get to its start.
  void page.evaluate(() => window.__chicago4d.treks.start('up-michigan-avenue'));
  await page.waitForSelector('.trek-modal', { timeout: 60000 });
  await page.click('.trek-modal button[data-id="walk"]');
  for (let i = 0; i < 4; i++) { await frames(20); await settle(400); }
  report.steps.push({ step: 'to the start', ...(await state()) });
  await shot('2a-card-to-the-start');
  await page.evaluate(() => window.__chicago4d.treks.end({ quiet: true }));

  // 3. The trek card: Under the River from its start.
  await page.evaluate(() => window.__chicago4d.treks.start('under-the-river', { jump: true }));
  for (let i = 0; i < 4; i++) { await frames(20); await settle(400); }
  report.steps.push({ step: 'goal 1', ...(await state()) });
  await shot('2-card-goal-1');
  // Reach goal 1, the tunnel's head: the goal-reached moment.
  await holdTimers(true);
  await page.evaluate(() => { const a = window.__chicago4d; a.walker.teleport({ local_e: 456.6, local_n: -268, yaw_deg: 0, pitch_deg: -6 }); });
  for (let i = 0; i < 3; i++) { await frames(12); await settle(300); }
  report.steps.push({ step: 'goal 1 reached', ...(await state()) });
  await shot('3-goal-reached');
  // The choice at the tunnel's head, picked with its key: the outcome on the card.
  await page.keyboard.press('1');
  await frames(4); await settle(500);
  report.steps.push({ step: 'choice picked', ...(await state()) });
  await shot('3b-choice-picked');
  await holdTimers(false);
  // The list of goals done, opened from the goal count.
  await page.evaluate(() => { document.querySelector('#trek-banner .tb-toggle')?.click(); });
  await frames(4); await settle(400);
  report.steps.push({ step: 'list', ...(await state()) });
  await shot('4-goals-done-list');
} catch (e) {
  console.error('QA failed', e); report.error = String(e);
} finally {
  report.errors = errors;
  fs.writeFileSync(path.join(out, `${tag}.json`), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report.steps.map((s) => ({ step: s.step, at: s.at, banner: s.banner })), null, 1), 'errors', errors.length);
  await browser.close(); server.close();
}
