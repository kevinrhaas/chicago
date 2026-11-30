#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3891 — burnt buildings coming down in pieces, looked at through the real app.
 *
 *   node tools/qa_fire_collapse_t3891.mjs --root ../../site/4d --viewport desktop --out /tmp/collapse
 *   node tools/qa_fire_collapse_t3891.mjs --stands dekoven --frames 120 --fps 12 --scale 0.5   (a clip's frames)
 *
 * Reads an already-published mirror (tools/publish.sh). At each stand it sets the fire time a
 * few minutes before the houses in view come down, runs the fire on at `--rate` fire seconds to
 * the real second with a fixed step, and writes stills at the listed real seconds (and, with
 * --frames, every frame for a clip), with the engine's reading: buildings collapsing, pieces
 * falling and lying, the falls heard. Software-rendered: frame times are relative only.
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const STANDS = [
  // Frame houses south of DeKoven Street, west of the barn, as the front comes up from the barn.
  { id: 'dekoven', label: 'Frame houses east of Jefferson Street', eye: [-268, -2004, 5], target: [-226, -2000, 4], lead: 16 },
  // Brick and stone on Washington Street east of the Court House square.
  { id: 'washington', label: 'Washington Street blocks', eye: [640, -396, 4.2], target: [760, -380, 10], lead: 38 },
  // A high look over the West Division frame streets.
  { id: 'west', label: 'The West Division from above', eye: [-560, -2080, 38], target: [-330, -1960, 2], lead: 17 },
];
function args(argv) {
  const o = { root: path.resolve(ROOT, '../../site/4d'), viewport: 'desktop', out: path.join(os.tmpdir(), 'collapse-3891'), stands: ['dekoven'],
    rate: 60, at: [0, 4, 8, 12, 16], frames: 0, fps: 12, scale: 1, detail: null, start: null };
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i].replace(/^--/, ''), v = argv[i + 1];
    if (k === 'stands') o.stands = v.split(','); else if (k === 'at') o.at = v.split(',').map(Number);
    else if (['rate', 'frames', 'fps', 'scale'].includes(k)) o[k] = Number(v); else o[k] = v;
  }
  o.root = path.resolve(o.root); o.out = path.resolve(o.out);
  return o;
}
const opts = args(process.argv.slice(2));
fs.mkdirSync(opts.out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ktx2': 'image/ktx2', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  try {
    let file = path.resolve(opts.root, `.${decodeURIComponent(new URL(req.url, 'http://x').pathname)}`);
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch { res.writeHead(404); res.end('missing'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const desktop = opts.viewport === 'desktop';
const vw = Math.round((desktop ? 1280 : 390) * opts.scale), vh = Math.round((desktop ? 800 : 780) * opts.scale);
const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, isMobile: !desktop, hasTouch: !desktop });
const page = await ctx.newPage(); page.setDefaultTimeout(3_600_000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const detail = opts.detail ?? (desktop ? 'full' : 'light');
const report = { stands: [], errors };
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/1871/?detail=${detail}&seed=3687`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 1_800_000, polling: 1000 });
  await page.waitForFunction(() => ['welcome', 'world'].includes(window.__chicago4d?.welcome?.state), null, { timeout: 120_000 }).catch(() => {});
  await page.evaluate(() => {
    const a = window.__chicago4d;
    if (a.welcome?.state === 'welcome') a.welcome.enter('spawn');
    document.exitPointerLock?.(); document.getElementById('control-help-gotit')?.click();
    a.renderer.setAnimationLoop(null); a.setAnimationHold(true);
  });
  await page.waitForFunction(() => document.getElementById('gate')?.hidden === true, null, { timeout: 60_000 });
  await page.addStyleTag({ content: '#look-tag{display:none!important}' });
  for (const id of opts.stands) {
    const s = STANDS.find((x) => x.id === id);
    const pose = (sp) => {
      const a = window.__chicago4d, { eye, target } = sp;
      a.setFly(true);
      a.walker.teleport({ local_e: eye[0], local_n: eye[1], altitude_m: eye[2], yaw_deg: Math.atan2(target[0] - eye[0], target[1] - eye[1]) * 180 / Math.PI,
        pitch_deg: Math.atan2(target[2] - eye[2], Math.hypot(target[0] - eye[0], target[1] - eye[1])) * 180 / Math.PI });
      a.step(); a.step();
    };
    // The fire time: the front at the target, plus the stand's lead (minutes), so the houses come down in view.
    const start = opts.start ?? await page.evaluate(async (sp) => {
      const iso = await window.__chicago4d.fire.catchAt(sp.target[0], sp.target[1]);
      if (!iso) return null;
      const t = new Date(`${iso}:00Z`).getTime() + sp.lead * 60_000;
      return new Date(t).toISOString().slice(0, 16);
    }, s);
    if (!start) { console.log(`${id}: the fire never reaches ${s.target}`); continue; }
    console.log(`${id}: fire time ${start}, rate ${opts.rate}`);
    await page.evaluate(async ({ sp, start, rate }) => {
      const a = window.__chicago4d;
      await a.fire.set(start, { rate });
    }, { sp: s, start, rate: opts.rate });
    await page.evaluate(pose, s);
    // Let the place stream in around the stand (held, the app draws only when stepped).
    for (let i = 0; i < 40; i++) { await page.evaluate(() => window.__chicago4d.step()); await page.waitForTimeout(250); }
    await page.evaluate(() => { const a = window.__chicago4d; a.fire.warm(6); a.step(); });
    const dt = 1 / (opts.frames ? opts.fps : 15);
    const stills = [...opts.at].sort((x, y) => x - y);
    let t = 0, frame = 0;
    const seen = new Set(); report.track = [];
    const last = opts.frames ? opts.frames * dt : stills[stills.length - 1];
    while (t <= last + 1e-6) {
      const want = stills.length && t >= stills[0] - 1e-6;
      if (want || opts.frames) {
        const file = opts.frames ? path.join(opts.out, `${opts.viewport}-${id}-f${String(frame).padStart(4, '0')}.jpg`) : path.join(opts.out, `${opts.viewport}-${id}-t${String(stills[0]).padStart(2, '0')}.jpg`);
        await page.evaluate(() => window.__chicago4d.step());
        await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
        const snap = await page.evaluate(() => { const s = window.__chicago4d.fire.snapshot(); return { iso: s.iso, collapsing: s.collapsing, burnt: s.burnt, collapse: s.collapse, falls: s.falls, chimneys: s.chimneys }; });
        if (want) { console.log(`  t=${t.toFixed(1)}s ${JSON.stringify(snap)} -> ${path.basename(file)}`); report.stands.push({ id, t, file, snap }); stills.shift(); }
        if (opts.frames) {
          // The falls heard from the stand this frame (each once, by id), for the clip's sound.
          const heard = await page.evaluate((e) => window.__chicago4d.fire.heard(e[0], e[1])?.falls ?? [], s.eye);
          for (const f of heard) if (!seen.has(f.id)) { seen.add(f.id); report.track.push({ t: +t.toFixed(3), kind: f.kind, size: f.size, d: +f.d.toFixed(1) }); }
        }
        frame++;
      }
      await page.evaluate((dt) => { const a = window.__chicago4d; a.fire.update(dt, a.camera); }, dt);
      t += dt;
    }
    // Every fall heard in the run, for the audio track (seconds into the run).
    report.falls = await page.evaluate(() => window.__chicago4d.fire.heard?.(0, 0)?.falls ?? []);
  }
} finally {
  fs.writeFileSync(path.join(opts.out, 'report.json'), JSON.stringify(report, null, 1));
  await browser.close(); server.close();
}
console.log(errors.length ? `QA FIRE COLLAPSE: page errors ${errors.slice(0, 3).join(' | ')}` : 'QA FIRE COLLAPSE DONE — no page errors');
