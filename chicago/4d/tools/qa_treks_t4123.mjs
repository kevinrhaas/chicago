#!/usr/bin/env node
// T-4123 — Treks, driven as a visitor plays them in 1871: the treks in Navigator › Jaunts, a far
// trek's start card and Jump there, the banner with its street-name direction and the goal light,
// End trek? and the Trek ended screen, then Under the River goal by goal (stood at each goal the
// way a walk would arrive there) to the Trek complete screen. Page screenshots at each step.
// Boots the source tree.
//   QA_DESKTOP=1 QA_OUT=/tmp/treks node tools/qa_treks_t4123.mjs     (phone without QA_DESKTOP)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const out = process.env.QA_OUT || path.join(os.tmpdir(), 'treks-4123');
fs.mkdirSync(out, { recursive: true });
const desktop = !!process.env.QA_DESKTOP;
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
    banner: b && !b.hidden ? [...b.querySelectorAll('.tb-n, .tb-goal, .tb-clock, .tb-dir, .tb-left')].map((x) => x.textContent).join(' | ') : null,
    modal: document.querySelector('.trek-modal h2')?.textContent ?? null };
});
// `y`: stood on a tunnel's roadway at that height (the tunnels' own arrival, as their cages use it).
const stand = async (e, n, yaw, pitch = 0, y = null) => {
  await page.evaluate(([e, n, yaw, pitch, y]) => {
    const a = window.__chicago4d, w = a.tunnels1871?.walk;
    if (y !== null) w?.arriveAt?.(y);
    a.walker.teleport({ local_e: e, local_n: n, yaw_deg: yaw, pitch_deg: pitch });
    w?.arriveAt?.(null);
  }, [e, n, yaw, pitch, y]);
  for (let i = 0; i < 4; i++) { await frames(20); await settle(300); }
  const s = await state(); console.log('  ', JSON.stringify(s)); return s;
};
const report = { tag, steps: [] };
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1871`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 1800000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await page.evaluate(() => { const a = window.__chicago4d; document.getElementById('home-roam')?.click(); document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click(); a.step(); });
  await page.waitForFunction(() => !!window.__chicago4d?.treks, null, { timeout: 300000, polling: 1000 });
  await settle(3000); await frames(10);
  // The list, in Navigator › Jaunts.
  await page.evaluate(async () => { const a = window.__chicago4d; await a.navigator.select('jaunts'); a.jauntsApp.segment('jaunts'); a.step(); });
  await settle(1500);
  await shot('1-navigator-treks');
  // A far trek: its start card, then Jump there.
  void page.evaluate(() => window.__chicago4d.treks.start('over-the-state-street-bridge'));
  await page.waitForSelector('.trek-modal', { timeout: 60000 });
  await settle(500);
  await shot('2-start-card');
  report.steps.push({ step: 'start card', ...(await state()) });
  await page.click('.trek-modal button[data-id="jump"]');
  for (let i = 0; i < 6; i++) { await frames(20); await settle(500); }
  await shot('3-banner-goal-1');
  report.steps.push({ step: 'jumped', ...(await state()) });
  // End trek? then Trek ended.
  await page.click('#trek-banner .tb-end');
  await settle(400);
  await shot('4-end-confirm');
  await page.click('#trek-banner .tb-yes');
  await page.waitForSelector('.trek-ended', { timeout: 60000 });
  await settle(500);
  await shot('5-trek-ended');
  report.steps.push({ step: 'ended', ...(await state()) });
  await page.click('.trek-modal button[data-id="keep"]');
  // Under the River, goal by goal.
  await page.evaluate(() => window.__chicago4d.treks.start('under-the-river', { jump: true }));
  for (let i = 0; i < 6; i++) { await frames(20); await settle(500); }
  await shot('6-under-the-river-start');
  report.steps.push({ step: 'under the river', ...(await state()) });
  report.steps.push({ step: 'tunnel head', ...(await stand(458, -268, 0, -4)) });
  await shot('7-tunnel-head');
  report.steps.push({ step: 'in the tunnel', ...(await stand(457.4, -60, 0, 2, 3.23 - 0.05 * (-60 + 252.99))) });
  await shot('8-in-the-tunnel');
  report.steps.push({ step: 'under the river', ...(await stand(456.6, 33, 0, 0, -10.485)) });
  report.steps.push({ step: 'north end', ...(await stand(452, 330, 0, 0)) });
  await shot('9-north-end');
  report.steps.push({ step: 'wells street', ...(await stand(330, 262, 190, 0)) });
  await shot('10-to-the-depot');
  await page.evaluate(() => window.__chicago4d.walker.teleport({ local_e: 327, local_n: 228, yaw_deg: 242, pitch_deg: 4 }));
  await page.waitForSelector('.trek-complete', { timeout: 120000 }).catch(() => {});
  for (let i = 0; i < 3; i++) { await frames(10); await settle(700); }
  await shot('11-trek-complete');
  report.steps.push({ step: 'complete', ...(await state()), records: await page.evaluate(() => window.__chicago4d.treks.records()),
    daybook: await page.evaluate(async () => (await window.__chicago4d.jaunts.daybook())?.keepsakes?.filter((k) => k.jaunt.startsWith('trek-')) ?? null) });
  await page.click('.trek-modal button[data-id="keep"]').catch(() => {});
  await page.evaluate(async () => { const a = window.__chicago4d; await a.navigator.select('jaunts'); a.jauntsApp.segment('jaunts'); a.step(); });
  await settle(1500);
  await shot('12-navigator-after');
} catch (error) {
  console.error(error);
  report.failure = String(error);
} finally {
  report.errors = errors;
  fs.writeFileSync(path.join(out, `${tag}-report.json`), JSON.stringify(report, null, 1));
  console.log(JSON.stringify({ errors, failure: report.failure ?? null }));
  await browser.close();
  server.close();
}
