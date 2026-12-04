#!/usr/bin/env node
// T-3553 — the owner, 2026-12-04: "the maids are sweeping and sometimes their arms and hands sweep
// through their clothing ... the way they hold a broom ... looks wildly unnatural ... everyone in
// general there is a problem with their hands". Close-ups on tools/human_task_strip.html of a body
// at a kind of work, walking, and standing, from a few sides, one sheet per (body, scene). A QA
// tool, not a gate step.
//   node tools/qa_arms_hands_t3553.mjs --assets reynolds_mary_1904_maid --scenes sweep,walk,stand,hands
//        [--out DIR] [--frames 6] [--lod 0]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const out = arg('out', '/tmp/arms-hands-3553');
fs.mkdirSync(out, { recursive: true });
const assets = arg('assets', 'reynolds_mary_1904_maid').split(',');
const scenes = arg('scenes', 'sweep,walk,stand,hands').split(',');
const frames = Number(arg('frames', 6)), lod = arg('lod', '0');
const { TASKS } = await import(path.join(root, 'renderers/web/js/human-tasks.js'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const W = Number(arg('w', 360)), Hh = Number(arg('h', 480));
const page = await browser.newPage({ viewport: { width: W, height: Hh } });
page.setDefaultTimeout(600000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
// Views: dir from the figure (it faces +X), distance, aim height.
const FAR = Number(arg('far', 2.4)), AIMY = Number(arg('aimy', 0.95));
const VIEWS = { front: [[1, 0.12, 0.05], FAR, AIMY], quarter: [[0.7, 0.2, 0.7], FAR, AIMY], side: [[0.05, 0.12, 1], FAR, AIMY],
  oside: [[0.05, 0.12, -1], FAR, AIMY], back: [[-0.8, 0.2, 0.5], FAR, AIMY] };
const HANDS = { front: [[1, 0.1, -0.3], 0.55, 'hand_r'], side: [[0.1, 0.1, -1], 0.55, 'hand_r'], quarter: [[1, 0.1, 0.3], 0.55, 'hand_l'], oside: [[0.1, 0.1, 1], 0.55, 'hand_l'] };
const shot = async (name) => fs.writeFileSync(path.join(out, name), Buffer.from((await page.evaluate(() => window.__tasks.snap())).split(',')[1], 'base64'));
for (const asset of assets) {
  for (const sc of scenes) {
    const sub = /^(hands|grip):/.test(sc) ? sc.split(':')[1] : null;
    const kind = TASKS[sc] ? sc : sc === 'hands' || sc === 'grip' ? 'sweep' : sub && TASKS[sub] ? sub : null;
    const mode = sub && !TASKS[sub] ? sub : sc;
    // A fresh page for each scene: a task's tools are kept in hand after the task is let go.
    await page.goto(`http://127.0.0.1:${server.address().port}/tools/human_task_strip.html?asset=${asset}&lod=${lod}&w=${W}&h=${Hh}&task=${kind ?? 'none'}`);
    await page.waitForFunction(() => window.__tasks && (window.__tasks.error || window.__tasks.actor?.body), null, { polling: 500 });
    const err = await page.evaluate(() => window.__tasks.error ?? null);
    if (err) { console.error(asset, err); break; }
    const views = sc.startsWith('hands') ? HANDS : VIEWS;
    await page.evaluate(({ kind, sc }) => {
      const t = window.__tasks;
      if (kind) t.step(1.2, { render: false });
      else { t.actor.setState(sc === 'walk' ? 'walking' : 'standing'); t.step(sc === 'stand' ? 3 : 0.6, { render: false }); }
    }, { kind, sc: mode });
    const cyc = kind ? TASKS[kind].cycle : mode === 'walk' ? 1.1 : 4;
    for (let f = 0; f < frames; f++) {
      if (mode === 'walk') await page.evaluate((s) => window.__tasks.walkOn(1.35 * s, s), f === 0 ? 0.05 : cyc / frames);
      else await page.evaluate((s) => window.__tasks.step(s, { render: false }), f === 0 ? 0.01 : cyc / frames);
      if (sc.startsWith('grip')) {
        // Down the handle and square to it, at each fist (gripFrame).
        for (const side of ['r', 'l']) for (const [v, how] of [['down', 'a'], ['across', 'x'], ['back', 'p']]) {
          const ok = await page.evaluate(({ side, how }) => {
            const t = window.__tasks, g = t.actor.actions.gripFrame(side);
            if (!g) return false;
            const d = how === 'a' ? g.a.clone().add(g.p.clone().multiplyScalar(-0.35)) : how === 'p' ? g.p.clone().negate().add(g.a.clone().multiplyScalar(0.3)) : g.a.clone().cross(g.p).add(g.p.clone().multiplyScalar(0.3));
            t.cam = { aim: g.pos.toArray(), dir: d.toArray(), dist: Number(new URLSearchParams(location.search).get('gd') ?? 0.42) }; t.render(); return true;
          }, { side, how });
          if (ok) await shot(`${asset}-${sc.replace(':', '_')}-${side}${v}-${f}.jpg`);
        }
        continue;
      }
      for (const [v, [dir, dist, y]] of Object.entries(views)) {
        await page.evaluate(({ dir, dist, y }) => { const t = window.__tasks; t.cam = typeof y === 'string' ? { aim: y, dir, dist } : { aim: 'actor', y, dir, dist }; t.render(); }, { dir, dist, y });
        await shot(`${asset}-${sc.replace(':', '_')}-${v}-${f}.jpg`);
      }
    }
    console.log(asset, sc, 'ok');
  }
}
if (errors.length) console.log('errors:', [...new Set(errors)].slice(0, 10).join('\n'));
await browser.close(); server.close();
