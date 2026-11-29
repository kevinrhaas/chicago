#!/usr/bin/env node
// T-3553 — the owner, 2026-11-29: "they should actually do what they need". Draws each kind of work
// (human-tasks.js) on tools/human_task_strip.html at a few moments of its cycle, for a body, and
// writes one sheet per body: a row per task, a column per moment. A QA tool, not a gate step.
//   node tools/qa_human_tasks_t3553.mjs --assets potawatomi_man_1812,woman_working_1812 --tasks weed,hoe
//        [--out DIR] [--view three-quarter] [--frames 4] [--lod 0]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const out = arg('out', '/tmp/human-tasks-3553');
fs.mkdirSync(out, { recursive: true });
const assets = arg('assets', 'potawatomi_man_1812').split(',');
const { TASK_KINDS, TASKS } = await import(path.join(root, 'renderers/web/js/human-tasks.js'));
const tasks = arg('tasks', TASK_KINDS.join(',')).split(',');
const frames = Number(arg('frames', 4)), view = arg('view', 'three-quarter'), lod = arg('lod', '0');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 420, height: 480 } });
page.setDefaultTimeout(600000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
for (const asset of assets) {
  await page.goto(`http://127.0.0.1:${server.address().port}/tools/human_task_strip.html?asset=${asset}&lod=${lod}&w=420&h=480&view=${view}&task=${tasks[0]}`);
  await page.waitForFunction(() => window.__tasks && (window.__tasks.error || window.__tasks.actor?.body), null, { polling: 500 });
  const err = await page.evaluate(() => window.__tasks.error ?? null);
  if (err) { console.error(asset, err); continue; }
  for (const kind of tasks) {
    await page.evaluate((k) => { window.__tasks.setTask(k); window.__tasks.step(1.2, { render: false }); }, kind);
    const cyc = TASKS[kind].cycle;
    for (let f = 0; f < frames; f++) {
      await page.evaluate((s) => window.__tasks.step(s), f === 0 ? 0.01 : cyc / frames);
      const data = await page.evaluate(() => window.__tasks.snap());
      fs.writeFileSync(path.join(out, `${asset}-${kind}-${f}.jpg`), Buffer.from(data.split(',')[1], 'base64'));
    }
    console.log(asset, kind, 'ok');
  }
}
if (errors.length) console.log('errors:', [...new Set(errors)].slice(0, 10).join('\n'));
await browser.close(); server.close();
