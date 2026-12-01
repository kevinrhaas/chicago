#!/usr/bin/env node
// T-3553 — the owner, 2026-11-30: "in 1904 i saw people holding brooms and they penetrated through
// their dresses". Puts each body in a skirt (or a coat's skirts) at each kind of work with a tool
// (human-tasks.js) on tools/human_task_strip.html, at a few moments of the work's cycle and on the
// walk with the tool carried, and measures how far the tool goes into the hanging cloth: every
// vertex of the tool in the hand against the cloth as it is skinned on that frame (its outermost
// surface round the body, on 48 rays and 2 cm rows, from the cloth's own hang). Writes a still per
// moment and a summary (worst depth per body and task). A QA tool, not a gate step.
//   node tools/qa_skirt_tools_t3553.mjs --assets reynolds_mary_1904_maid --tasks sweep,hoe
//        [--out DIR] [--view three-quarter] [--frames 6] [--lod 0] [--walk 1] [--shots 1]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const out = arg('out', '/tmp/skirt-tools-3553');
fs.mkdirSync(out, { recursive: true });
const assets = arg('assets', 'reynolds_mary_1904_maid').split(',');
const { TASKS } = await import(path.join(root, 'renderers/web/js/human-tasks.js'));
const tasks = arg('tasks', 'sweep,hoe,rake,water,carry,wood,pound,cook,scrub').split(',');
const frames = Number(arg('frames', 6)), view = arg('view', 'three-quarter'), lod = arg('lod', '0');
const walk = arg('walk', '1') === '1', shots = arg('shots', '1') === '1';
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

// In the page: each vertex of the tool against the cloth as skinned now. A point is through the
// cloth when a level ray from it straight out from the body (away from the pelvis's upright line)
// meets the cloth: that far inside it. Every hanging and sewn-on garment of the figure counts, in
// whatever pose the skirt is in (a bell, or on the legs stooped or knelt).
const PROBE = () => {
  const api = window.__tasks, a = api.actor, THREE = api.THREE;
  const b = a.skirt?.binding;
  if (!b) return { skirt: false };
  // The bones as posed this step (an unrendered step leaves the cloth's bones where they were drawn last).
  let top = a.root; while (top.parent) top = top.parent; top.updateMatrixWorld(true);
  const tris = [], v = new THREE.Vector3();
  for (const o of b.own) {
    const m = o.mesh; m.updateWorldMatrix(true, false);
    const pos = m.geometry.attributes.position, idx = m.geometry.index;
    const W = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; }
    const n = idx ? idx.count : pos.count;
    for (let t = 0; t < n; t += 3) { const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2; tris.push(W, i0, i1, i2); }
  }
  b.pelvis.updateWorldMatrix(true, false);
  const pc = new THREE.Vector3().setFromMatrixPosition(b.pelvis.matrixWorld);
  const ray = new THREE.Ray(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), hit = new THREE.Vector3();
  let worst = 0, where = null;
  const things = [...Object.values(a.taskState?.tools ?? {}), a.taskState?.item].filter((g) => g && g.visible);
  for (const g of things) g.traverse((o) => {
    if (!o.isMesh) return;
    o.updateWorldMatrix(true, false);
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      if (v.y > pc.y + 0.05) continue;   // over the hips: the bodice, not the hanging cloth
      const dir = new THREE.Vector3(v.x - pc.x, 0, v.z - pc.z);
      if (dir.lengthSq() < 1e-6) continue;
      ray.set(v, dir.normalize());
      let near = Infinity;
      for (let t = 0; t < tris.length; t += 4) {
        const W = tris[t], i0 = tris[t + 1] * 3, i1 = tris[t + 2] * 3, i2 = tris[t + 3] * 3;
        // cheap reject: the triangle wholly behind the ray's start or too far
        A.set(W[i0], W[i0 + 1], W[i0 + 2]); B.set(W[i1], W[i1 + 1], W[i1 + 2]); C.set(W[i2], W[i2 + 1], W[i2 + 2]);
        const ymin = Math.min(A.y, B.y, C.y), ymax = Math.max(A.y, B.y, C.y);
        if (v.y < ymin - 1e-4 || v.y > ymax + 1e-4) continue;
        if (ray.intersectTriangle(A, B, C, false, hit)) { const d = hit.distanceTo(v); if (d < near) near = d; }
      }
      if (near < 0.8 && near > worst) { worst = near; where = { tool: g.name || o.name, y: +v.y.toFixed(3), az: Math.round(Math.atan2(dir.x, dir.z) * 180 / Math.PI) }; }
    }
  });
  return { skirt: true, depth: +worst.toFixed(4), where, mode: a.skirt.mode };
};

const summary = {};
for (const asset of assets) {
  await page.goto(`http://127.0.0.1:${server.address().port}/tools/human_task_strip.html?asset=${asset}&lod=${lod}&w=420&h=480&view=${view}&task=${tasks[0]}`);
  await page.waitForFunction(() => window.__tasks && (window.__tasks.error || window.__tasks.actor?.body), null, { polling: 500 });
  const err = await page.evaluate(() => window.__tasks.error ?? null);
  if (err) { console.error(asset, err); continue; }
  for (const kind of tasks) {
    await page.evaluate((k) => { window.__tasks.setTask(k); window.__tasks.step(1.2, { render: false }); }, kind);
    const cyc = TASKS[kind].cycle, rec = summary[`${asset} ${kind}`] = { work: 0, carry: 0, at: null };
    for (let f = 0; f < frames; f++) {
      await page.evaluate((s) => window.__tasks.step(s, { render: false }), f === 0 ? 0.01 : cyc / frames);
      const p = await page.evaluate(PROBE);
      if (!p.skirt) { rec.skirt = false; break; }
      if (p.depth > rec.work) { rec.work = p.depth; rec.at = { f, ...p.where }; }
      if (shots) {
        const data = await page.evaluate(() => { window.__tasks.step(0, { render: true }); return window.__tasks.snap(); });
        fs.writeFileSync(path.join(out, `${asset}-${kind}-${f}.jpg`), Buffer.from(data.split(',')[1], 'base64'));
      }
    }
    if (walk && rec.skirt !== false) {
      // The tool carried: a few steps along the way, measured at each.
      for (let w = 0; w < 8; w++) {
        await page.evaluate((w) => { if (w % 2 === 1) window.__tasks.turn(180); window.__tasks.walkOn(0.3, 0.3); }, w);
        const p = await page.evaluate(PROBE);
        (rec.steps ??= []).push(p.depth);
        if (p.depth > rec.carry) { rec.carry = p.depth; rec.carryAt = p.where; }
        if (shots && w === 7) {
          const data = await page.evaluate(() => { window.__tasks.step(0, { render: true }); return window.__tasks.snap(); });
          fs.writeFileSync(path.join(out, `${asset}-${kind}-walk.jpg`), Buffer.from(data.split(',')[1], 'base64'));
        }
      }
      await page.evaluate(() => { window.__tasks.actor.setState('working'); window.__tasks.step(1.0, { render: false }); });
    }
    console.log(asset, kind, JSON.stringify(rec));
  }
}
fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summary, null, 1));
if (errors.length) console.log('errors:', [...new Set(errors)].slice(0, 10).join('\n'));
await browser.close(); server.close();
