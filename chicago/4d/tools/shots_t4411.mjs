#!/usr/bin/env node
// T-4411 — before/after views of the Chrysler demonstration field and the Florida Show's stands,
// and Home. SHOT_TAG=before|after QA_DESKTOP=1 QA_OUT=/tmp/t4411 node tools/shots_t4411.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const year = '1933';
const out = process.env.QA_OUT || path.join(os.tmpdir(), 't4411-shots');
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
const tag = (desktop ? 'desktop' : 'phone') + '-' + (process.env.SHOT_TAG || 'after');
const frames = (n) => page.evaluate((n) => { const a = window.__chicago4d; for (let i = 0; i < n; i++) a.step(); }, n);
const settle = (ms) => page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
const shot = async (name) => { const file = path.join(out, `${tag}-${name}.jpg`); await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 600000 }); console.log('  wrote', file); };
const state = () => page.evaluate(() => {
  const a = window.__chicago4d, b = document.getElementById('trek-banner');
  return { trek: a.treks?.state ?? null, at: { e: Math.round(a.walker.state.e), n: Math.round(a.walker.state.n) },
    aboard: a.transitRide?.aboard ?? (a.ferrisRide?.active ? { word: 'ferris', phase: a.ferrisRide.phase } : null),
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

const views = [
  ['chrysler-terrace', { e: 2376.8, n: -5406.6, yaw: 252, pitch: -7 }],
  ['chrysler-above', { e: 2450, n: -5470, alt: 70, yaw: 285, pitch: -34 }],
  ['florida-above', { e: 2262, n: -4560, alt: 30, yaw: 218, pitch: -32 }],
  ['florida-front', { e: 2246.5, n: -4597.3, yaw: 256, pitch: -4 }],
];
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/renderers/web/index.html?year=1933`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 1800000, polling: 1000 });
  await page.waitForFunction(() => window.__chicago4d?.welcome?.state === 'welcome', null, { timeout: 120000, polling: 500 }).catch(() => {});
  await settle(1500);
  if (process.env.SHOT_TAG === 'before') {
    // Home as dev has it: no Treks choice.
    await page.evaluate(() => { const b = document.getElementById('welcome-treks'); if (b) b.hidden = true; document.querySelector('.welcome-actions')?.removeAttribute('data-treks'); });
    await settle(300);
  }
  await shot('home');
  await page.evaluate(() => { window.__chicago4d.welcome?.enter?.('spawn'); });
  await settle(1500);
  await page.evaluate(() => { document.getElementById('control-help-gotit')?.click(); document.exitPointerLock?.(); });
  for (const [name, v] of views) {
    await page.evaluate((v) => { const a = window.__chicago4d; a.setFly(!!v.alt);
      a.walker.teleport({ local_e: v.e, local_n: v.n, ...(v.alt ? { altitude_m: v.alt } : {}), yaw_deg: v.yaw, pitch_deg: v.pitch }); }, v);
    for (let i = 0; i < 4; i++) { await frames(20); await settle(400); }
    await shot(name);
  }
} catch (error) { console.error(error); errors.push(String(error)); }
finally {
  console.log(JSON.stringify({ errors }));
  await browser.close(); server.close();
}
