#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4317 (People H32, "connect work, idle and locomotion"): the views in motion the audit asks for.
// One real figure (humans.js, on tools/human_task_strip.html) at each kind of work the audit names,
// filmed through the joins: at the work, called away part way through a stroke (the work taken
// off, a walk off), the work taken up again where they stop, a walk on to the work's next place
// with the work kept, at it again, then the work over and standing. A QA
// tool, not a gate step: test_human_task_interrupts.mjs holds the bones; this draws them.
//   node tools/qa_task_blend_t4317.mjs [--assets a,b] [--tasks weed,sweep] [--out DIR] [--w 640 --h 720]
//        [--fps 15] [--view three-quarter]     (the figure is stepped at 30 Hz: --fps is 30 at most)
// Writes DIR/<asset>/<task>/f0000.jpg ... with the phase lettered on each frame, DIR/<asset>/<task>.json
// (the frame each phase starts at) and, where ffmpeg is on the PATH, DIR/<asset>.mp4.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const out = arg('out', '/tmp/task-blend-4317');
const assets = arg('assets', 'reynolds_mary_1904_maid,glessner_john_j_1904').split(',');
// The kinds test_human_task_interrupts.mjs interrupts (the audit's gardening, sweeping, carrying,
// a block and an axe, a pail, a pedlar's basket, the smith's trough).
const tasks = arg('tasks', 'weed,sweep,hay,split,wood,water,basket,quench').split(',');
const W = Number(arg('w', 640)), H = Number(arg('h', 720)), fps = Number(arg('fps', 15)), view = arg('view', 'three-quarter');
const { TASKS } = await import(path.join(root, 'renderers/web/js/human-tasks.js'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const mac = process.platform === 'darwin';
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, headless: !mac,
  args: mac ? ['--ignore-gpu-blocklist', '--use-angle=metal'] : ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const report = [];
for (const asset of assets) {
  await page.goto(`http://127.0.0.1:${server.address().port}/tools/human_task_strip.html?asset=${asset}&lod=0&w=${W}&h=${H}&view=${view}&task=${tasks[0]}`);
  await page.waitForFunction(() => window.__tasks && (window.__tasks.error || window.__tasks.actor?.body), null, { polling: 500 });
  const err = await page.evaluate(() => window.__tasks.error ?? null);
  if (err) { console.error(asset, err); continue; }
  const gpu = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const d = g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
  let n = 0;
  const all = path.join(out, asset, '_all');
  fs.mkdirSync(all, { recursive: true });
  for (const kind of tasks) {
    const cyc = TASKS[kind].cycle;
    // Part way through the second stroke (or stoop): never on a cycle's seam.
    // The two walks the day engine gives someone at work (human-days.js): called away (syncTasks takes
    // the work off, then the walk) and on to the work's next place (the work kept, a bed's next spot
    // or a haul's other pile).
    const phases = [['at work', cyc * 1.37, 'work'], ['called away', 2.4, 'call'], ['work taken up', Math.max(3, cyc * 1.2), 'work'],
      ['on to the next place', 2.0, 'walk'], ['at work again', Math.max(2.6, cyc * 1.1), 'work'], ['work over', 2.2, 'stand']];
    const got = await page.evaluate(async ({ kind, phases, fps, view }) => {
      const api = window.__tasks, a = api.actor, every = Math.max(1, Math.round(30 / fps));
      const dir = { 'three-quarter': [0.75, 0.35, 0.65], side: [0, 0.18, 1], front: [1, 0.15, 0], rear: [-1, 0.2, 0.2] }[view] ?? [0.75, 0.35, 0.65];
      api.cam = { aim: 'actor', y: 0.85, dist: 5.4, dir };
      // Back at the start for each kind, at the work a while before the film begins.
      a.tow = () => ({ e: 0, n: 0, heading: 90 }); api.step(1 / 30, { render: false }); a.tow = null;
      api.setTask(kind); api.step(2.5, { render: false });
      const gl = document.querySelector('canvas'), pad = document.createElement('canvas');
      pad.width = gl.width; pad.height = gl.height;
      const g = pad.getContext('2d');
      const frames = [], starts = [];
      let tick = 0, t = 0;
      for (const [label, seconds, mode] of phases) {
        starts.push({ label, frame: frames.length, t: +t.toFixed(3) });
        if (mode === 'walk' || mode === 'call') {
          if (mode === 'call') a.setTask(null);
          a.setState('walking');
          const h = a.heading * Math.PI / 180, v = 1.25 / 30;
          a.tow = () => ({ e: a.e + Math.sin(h) * v, n: a.n + Math.cos(h) * v, heading: a.heading });
        } else if (mode === 'work') { a.tow = null; a.setTask(kind); a.setState('working'); }
        else { a.tow = null; a.setTask(null); a.setState('standing'); }
        for (let i = 0; i < Math.round(seconds * 30); i++) {
          api.step(1 / 30); t += 1 / 30;
          if (tick++ % every) continue;
          g.drawImage(gl, 0, 0);
          g.font = '600 20px system-ui'; g.fillStyle = '#000a'; g.fillRect(0, 0, pad.width, 34);
          g.fillStyle = '#fff'; g.fillText(`${kind} · ${label} · ${t.toFixed(2)} s`, 10, 24);
          frames.push(pad.toDataURL('image/jpeg', 0.86));
        }
      }
      a.tow = null;
      return { frames, starts };
    }, { kind, phases, fps, view });
    const dirOut = path.join(out, asset, kind);
    fs.mkdirSync(dirOut, { recursive: true });
    got.frames.forEach((f, i) => {
      const b = Buffer.from(f.slice(f.indexOf(',') + 1), 'base64');
      fs.writeFileSync(path.join(dirOut, `f${String(i).padStart(4, '0')}.jpg`), b);
      fs.writeFileSync(path.join(all, `f${String(n++).padStart(5, '0')}.jpg`), b);
    });
    fs.writeFileSync(path.join(out, asset, `${kind}.json`), JSON.stringify({ asset, kind, fps, gpu, starts: got.starts, frames: got.frames.length }, null, 1));
    report.push({ asset, kind, frames: got.frames.length, starts: got.starts.map((s) => s.frame) });
    console.log(JSON.stringify(report.at(-1)));
  }
  const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(30 / Math.max(1, Math.round(30 / fps))), '-i', path.join(all, 'f%05d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', path.join(out, `${asset}.mp4`)]);
  console.log(ff.error || ff.status ? `${asset}: no film (ffmpeg ${ff.error?.code ?? ff.status})` : `${asset}: ${path.join(out, `${asset}.mp4`)} | ${gpu}`);
  fs.rmSync(all, { recursive: true, force: true });
}
await browser.close(); server.close();
if (errors.length) { console.error(`page errors:\n${[...new Set(errors)].slice(0, 12).join('\n')}`); process.exitCode = 1; }
