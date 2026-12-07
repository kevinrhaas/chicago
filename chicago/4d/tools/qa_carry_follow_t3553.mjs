#!/usr/bin/env node
// T-3553 — Kevin, 2026-12-07: deck hands carrying boxes "jump up and down and the box stays perfectly
// level ... when people are walking and carrying the box, it does not move with them, it moves in a
// perfect line and the person moves around it". Walks one person carrying each hauled thing on
// tools/human_task_strip.html and measures, every frame, how the thing moves against the body: the
// rise and fall of the hips and of the thing, and how far each palm is from its side of the thing.
// Writes a few frames and a JSON reading. A QA tool, not a gate step.
//   node tools/qa_carry_follow_t3553.mjs [--assets a,b] [--tasks carry,wood] [--out DIR] [--shots 1]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = process.cwd(), require = createRequire(path.join(root, 'tools/qa.mjs'));
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const out = arg('out', '/tmp/carry-follow-3553');
fs.mkdirSync(out, { recursive: true });
const assets = arg('assets', 'anonymous_working_driver_1904').split(',');
const tasks = arg('tasks', 'carry').split(',');
const shots = arg('shots', '1') !== '0';
const frameCount = Number(arg('frames', 8)), stepS = Number(arg('step', 2 / 30)), dist = Number(arg('dist', 2.1));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 520, height: 560 } });
page.setDefaultTimeout(600000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const report = {};
for (const asset of assets) {
  for (const kind of tasks) {
    await page.goto(`http://127.0.0.1:${server.address().port}/tools/human_task_strip.html?asset=${asset}&lod=0&w=520&h=560&view=side&task=${kind}`);
    await page.waitForFunction(() => window.__tasks && (window.__tasks.error || window.__tasks.actor?.body), null, { polling: 500 });
    const err = await page.evaluate(() => window.__tasks.error ?? null);
    if (err) { console.error(asset, err); continue; }
    // Up off the first pile, then a walk with it, a frame at a time.
    const r = await page.evaluate(() => {
      const T = window.__tasks, a = T.actor, V = T.THREE.Vector3;
      T.step(7, { render: false });
      const bone = (n) => { let b = null; a.body.scene.traverse((o) => { if (!b && o.isBone && o.name === n) b = o; }); return b; };
      const pelvis = bone('pelvis'), handR = bone('hand_r'), handL = bone('hand_l');
      const rows = [];
      for (let i = 0; i < 75; i++) {
        T.walkOn(0.045, 1 / 30);
        const item = a.taskState?.item;
        if (!item?.visible) { rows.push(null); continue; }
        a.root.updateWorldMatrix(true, true);
        const g = a.root.getWorldPosition(new V()), b = item.getWorldPosition(new V()), p = pelvis.getWorldPosition(new V());
        const hr = handR.getWorldPosition(new V()), hl = handL.getWorldPosition(new V());
        const up = new V(0, 1, 0).applyQuaternion(item.getWorldQuaternion(new T.THREE.Quaternion()));
        rows.push({ tilt: Math.acos(Math.min(1, up.y)) * 180 / Math.PI, g: g.y, box: b.y - g.y, hip: p.y - g.y, boxX: b.x, hipX: p.x, hr: hr.distanceTo(b), hl: hl.distanceTo(b),
          boxSide: b.z - g.z, hipSide: p.z - g.z });
      }
      return rows;
    });
    // On a hull's deck (fleet-helm.js): stood at `standY` 2.4 m over a ground of 0 (her berth's water),
    // heaving 0.15 m, the hand standing with the thing as a carried hand does. How far the thing
    // rises and falls against the feet (0: it goes with him).
    const deck = await page.evaluate(() => {
      const T = window.__tasks, a = T.actor, V = T.THREE.Vector3;
      a.setState('standing');
      const rel = [];
      for (let i = 0; i < 60; i++) {
        a.standY = 2.4 + 0.15 * Math.sin(i / 60 * Math.PI * 4);
        a.place();   // (fleet-helm.js stands a carried hand on her deck each frame)
        T.step(1 / 30, { render: false });
        const item = a.taskState?.item;
        if (!item?.visible) continue;
        rel.push(item.getWorldPosition(new V()).y - a.root.getWorldPosition(new V()).y);
      }
      a.standY = null; a.setState('working');
      return rel.length ? { frames: rel.length, rel_rise_m: +(Math.max(...rel) - Math.min(...rel)).toFixed(4), above_feet_m: +(rel.reduce((x, y) => x + y, 0) / rel.length).toFixed(3) } : null;
    });
    const rows = r.filter(Boolean);
    const span = (k) => { const v = rows.map((x) => x[k]); return +(Math.max(...v) - Math.min(...v)).toFixed(4); };
    const corr = (a, b) => { const n = rows.length, ma = rows.reduce((s, x) => s + x[a], 0) / n, mb = rows.reduce((s, x) => s + x[b], 0) / n;
      let sab = 0, sa = 0, sb = 0; for (const x of rows) { sab += (x[a] - ma) * (x[b] - mb); sa += (x[a] - ma) ** 2; sb += (x[b] - mb) ** 2; }
      return +(sab / Math.sqrt(sa * sb || 1)).toFixed(3); };
    const reading = { frames: rows.length, hip_rise_m: span('hip'), box_rise_m: span('box'), rise_corr: corr('hip', 'box'),
      hip_sway_m: span('hipSide'), box_sway_m: span('boxSide'), sway_corr: corr('hipSide', 'boxSide'),
      palm_gap_r_m: span('hr'), palm_gap_l_m: span('hl'), tilt_max_deg: +Math.max(...rows.map((x) => x.tilt)).toFixed(2), deck };
    report[`${asset}:${kind}`] = reading;
    console.log(asset, kind, JSON.stringify(reading));
    if (shots) {
      // A stride a frame at a time, the camera kept level beside the walker (it never rises or falls
      // with the body), so a level line and the body's bob read against the frame.
      for (const view of ['side', 'three-quarter']) {
        for (let f = 0; f < frameCount; f++) {
          const data = await page.evaluate(([v, stepS, dist]) => {
            const T = window.__tasks, a = T.actor;
            T.walkOn(1.3 * stepS, stepS);
            const p = a.root.getWorldPosition(new T.THREE.Vector3());
            T.cam = { aim: [p.x, 1.05, p.z], dist, dir: { side: [0, 0, 1], 'three-quarter': [0.8, 0.05, 0.6] }[v] };
            T.render(); return T.snap();
          }, [view, stepS, dist]);
          fs.writeFileSync(path.join(out, `${asset}-${kind}-${view}-${f}.jpg`), Buffer.from(data.split(',')[1], 'base64'));
        }
      }
    }
  }
}
fs.writeFileSync(path.join(out, 'reading.json'), JSON.stringify(report, null, 1));
if (errors.length) console.log('errors:', [...new Set(errors)].slice(0, 10).join('\n'));
await browser.close(); server.close();
