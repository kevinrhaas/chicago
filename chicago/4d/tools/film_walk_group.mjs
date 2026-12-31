#!/usr/bin/env node
// film_walk_group.mjs — T-4316 (People H31): film tools/human_walk_group.html, a rank of people
// set off together, one JPEG a step of the page's manual clock, and report each person's walk
// phase so a reader can see who stays in step.
//
//   node tools/film_walk_group.mjs --out /tmp/group [--root <a chicago/4d checkout>]
//        [--w 960 --h 540] [--seconds 8] [--fps 30] [--every 1] [--query "assets=...&n=8"]
//
// --root films another checkout's people (a worktree of dev, for a before) with this page:
// the page is copied into that tree's tools/ for the run and removed after. Writes
// <out>/f0000.jpg... (every --every'th step) and <out>/phases.json ({ t, phases[] } every step).
// It draws only the frames it keeps; --no-frames steps the clock and records phases alone.
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const root = path.resolve(arg('root', path.join(here, '..')));
const out = path.resolve(arg('out', '/tmp/walk-group'));
const W = Number(arg('w', 960)), H = Number(arg('h', 540));
const seconds = Number(arg('seconds', 8)), fps = Number(arg('fps', 30)), every = Number(arg('every', 1));
const query = arg('query', 'assets=mahoney_patrick_1835&n=8');
const noFrames = process.argv.includes('--no-frames');

const page = path.join(root, 'tools', 'human_walk_group.html');
const copied = path.resolve(root) !== path.resolve(here, '..');
if (copied) await fs.copyFile(path.join(here, 'human_walk_group.html'), page);
await fs.mkdir(out, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.bin': 'application/octet-stream' };
const server = http.createServer(async (req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(root)) { res.writeHead(403).end(); return; }
  try { const b = await fs.readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] ?? 'application/octet-stream' }).end(b); }
  catch { res.writeHead(404).end(); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const port = server.address().port;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const tab = await browser.newPage({ viewport: { width: W, height: H } });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(String(e)));
  await tab.goto(`http://127.0.0.1:${port}/tools/human_walk_group.html?w=${W}&h=${H}&${query}`);
  const ready = await tab.evaluate(() => window.__group.ready.then((r) => r, (e) => ({ error: String(e?.stack ?? e) })));
  if (ready.error) throw new Error(ready.error);
  const rows = [];
  const frames = Math.round(seconds * fps);
  for (let f = 0; f <= frames; f++) {
    const keep = f % every === 0;
    const r = await tab.evaluate(([dt, draw]) => window.__group.step(dt, { render: draw }), [f === 0 ? 0 : 1 / fps, keep && !noFrames]);
    rows.push(r);
    if (!keep || noFrames) continue;
    const url = await tab.evaluate(() => window.__group.renderer.domElement.toDataURL('image/jpeg', 0.9));
    await fs.writeFile(path.join(out, `f${String(f / every).padStart(4, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await fs.writeFile(path.join(out, 'phases.json'), JSON.stringify({ ready, query, fps, every, rows }, null, 1));
  if (errors.length) console.error(`page errors:\n${errors.join('\n')}`);
  console.log(`${noFrames ? 0 : Math.floor(frames / every) + 1} frames, ${rows.length} phase rows to ${out} (${ready.n} people: ${ready.ids.join(', ')})`);
} finally {
  await browser.close();
  server.close();
  if (copied) await fs.rm(page, { force: true });
}
