// SPDX-License-Identifier: GPL-3.0-or-later
// T-4319 (People H34): a lateral pan and a follow past the far crowd, on a stepped clock, read from the
// layer's own instance data every frame and photographed at chosen frames.
//
//   node tools/qa_crowd_pan_follow.mjs [--phone] [--tier full|balanced|light] [--compact] [--run]
//        [--root <a chicago/4d checkout, e.g. a dev worktree for "before">] [--out <dir>] [--frames 300]
//        [--modes pan,follow] [--no-shots] [--override <served path>=<file>]...
//
// --override serves a file in place of the tree's (a "before" run: git show origin/dev:chicago/4d/
// renderers/web/js/crowd.js > /tmp/crowd.dev.js, then --override renderers/web/js/crowd.js=/tmp/crowd.dev.js).
//
// Desktop is a 3840 x 2160 drawing buffer (4K); --phone a 390 x 780 phone at 2x, on the memory diet
// (Light, compact) as every phone is. REAL_GPU=1 launches the browser without SwiftShader (a Mac's Metal:
// PW_EXECUTABLE may name a Chrome), which is the run that can judge pixels and frame cost; the
// default software renderer is deterministic and judges motion only (its milliseconds are the CPU's).
//
// Per person per frame it reads what tools/crowd_pan.html's `trace()` returns (middle body or card,
// drawn heading, walk phase, load on them, seated or set to the hip, projected height) and reports:
//   heading  the largest drawn turn in one frame by a straight walker (a flip is > 30 degrees);
//   strobe   a walk phase that steps backwards, or jumps more than 2.5 of the eight frames in one;
//   freeze   a walker moving while its phase holds still for 10 frames (a third of a second);
//   hand-over the phase gap where someone crosses between middle body and card;
//   props    frames a carrier is drawn on screen without the thing carried, by lane;
//   seated   frames a sitter is drawn on its seated frame/picture vs set to the hip;
//   cost     projected height at each lane (30/50/70/110/200/350 m), the layer's update ms a frame,
//            and a shot's render ms, draws and triangles.
// It never fails: it writes trace.json (and JPEGs unless --no-shots) for a person to read.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const argv = process.argv.slice(2);
const arg = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const phone = argv.includes('--phone');
const tier = arg('--tier', phone ? 'light' : 'full');
const compact = phone || argv.includes('--compact');
const root = path.resolve(arg('--root', path.join(path.dirname(fileURLToPath(import.meta.url)), '..')));
const out = path.resolve(arg('--out', `/tmp/crowd-pan-${phone ? 'phone' : 'desktop'}-${tier}`));
const nFrames = Number(arg('--frames', 300));
const modes = arg('--modes', 'pan,follow').split(',');
const shots = !argv.includes('--no-shots');
const dumpKeys = new Set((arg('--dump', '') ?? '').split(',').filter(Boolean));   // per-frame rows for these people
fs.mkdirSync(out, { recursive: true });
// The page is this tree's (the harness); the crowd it drives is --root's.
const overrides = new Map();
argv.forEach((a, i) => { if (a === '--override') { const [k, v] = argv[i + 1].split('='); overrides.set('/' + k.replace(/^\//, ''), path.resolve(v)); } });
const page0 = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'crowd_pan.html'));

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream' };
const server = http.createServer((req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (url === '/tools/crowd_pan.html') { res.setHeader('Content-Type', 'text/html'); res.end(page0); return; }
    const file = overrides.get(url) ?? path.resolve(root, '.' + url);
    if (overrides.has(url)) { res.setHeader('Content-Type', types[path.extname(url)] ?? 'application/octet-stream'); fs.createReadStream(file).pipe(res); return; }
    if (!file.startsWith(root + path.sep) || !fs.statSync(file).isFile()) throw Error();
    res.setHeader('Content-Type', types[path.extname(file)] ?? 'application/octet-stream');
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const real = process.env.REAL_GPU === '1';
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: real ? (process.platform === 'darwin' ? ['--use-angle=metal'] : []) : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const wrapDeg = (x) => ((((x * 180) / Math.PI + 180) % 360) + 360) % 360 - 180;
const wrap8 = (x) => ((((x + 4) % 8) + 8) % 8) - 4;
const report = { root, overrides: Object.fromEntries(overrides), tier, compact, phone, real, frames: nFrames, at: new Date().toISOString(), modes: {} };

try {
  for (const mode of modes) {
    const page = await browser.newPage(phone
      ? { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 3840, height: 2160 }, deviceScaleFactor: 1 });
    page.setDefaultTimeout(600000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const qs = new URLSearchParams({ mode, tier, compact: compact ? '1' : '0', run: argv.includes('--run') ? '1' : '0' });
    await page.goto(`http://127.0.0.1:${server.address().port}/tools/crowd_pan.html?${qs}`);
    await page.waitForFunction(() => window.__pan.ready || window.__pan.error, null, { polling: 500 });
    const err = await page.evaluate(() => window.__pan.error);
    if (err) throw Error(err);
    const buffer = await page.evaluate(() => window.__pan.buffer());
    const shotAt = new Set([0, Math.floor(nFrames / 2), nFrames - 1]);
    const prev = new Map(), still = new Map(), r = {
      buffer, census: null, stepMs: [], heading: { worstDeg: 0, worstKey: null, flips: 0 }, strobe: { backwards: 0, jumps: 0, worst: 0, worstKey: null },
      dump: {}, freeze: { runs: 0, longestFrames: 0, key: null }, handover: { crossings: 0, worstPhaseGap: 0 }, props: {}, seated: {}, px: {}, shots: [],
    };
    for (let f = 0; f < nFrames; f++) {
      const ms = await page.evaluate(() => window.__pan.step(1));
      r.stepMs.push(ms);
      const rows = await page.evaluate(() => window.__pan.trace());
      for (const p of rows) {
        const rep = p.mid ? 'mid' : p.card ? 'card' : null;
        const phase = p.mid ? (p.mid.frame < 8 ? p.mid.frame + p.mid.blend : null) : p.card && p.card.start === 1 && p.card.count > 0 ? (p.card.count === 2 ? 1 : 0) + (p.card.u / p.card.count) * 8 : null;   // crowd.js cardLayout: two strides read from frame 1
        const yaw = p.mid?.yaw ?? p.card?.yaw ?? null;
        const was = prev.get(p.key);
        if (dumpKeys.has(p.key)) (r.dump[p.key] ??= []).push({ f, ...p });
        if (p.onScreen && rep) (r.px[p.lane] ??= []).push(p.px);
        if (p.load != null && p.onScreen && p.wm + p.wf > 0.5) { const b = (r.props[`${p.key.split('_')[0]}:${p.lane}`] ??= { drawn: 0, withLoad: 0 }); b.drawn++; if (p.load) b.withLoad++; }
        if (p.kind === 'seat' && rep) { const b = (r.seated[p.lane] ??= { drawn: 0, seat: 0, sunk: 0, as: {} }); b.drawn++; if (p.seat === 'seat') b.seat++; else if (p.seat === 'sunk') b.sunk++; b.as[rep] = (b.as[rep] ?? 0) + 1; }
        if (was && rep && was.rep && p.kind !== 'seat') {
          const moved = Math.hypot(p.e - was.e, p.n - was.n);
          if (rep === was.rep && yaw != null && was.yaw != null && p.kind !== 'stop') {
            const dy = Math.abs(wrapDeg(yaw - was.yaw));
            if (dy > r.heading.worstDeg) { r.heading.worstDeg = dy; r.heading.worstKey = `${p.key}@${f}`; }
            if (dy > 30) r.heading.flips++;
          }
          if (phase != null && was.phase != null) {
            const dp = wrap8(phase - was.phase);
            if (rep !== was.rep) { r.handover.crossings++; r.handover.worstPhaseGap = Math.max(r.handover.worstPhaseGap, Math.abs(dp)); }
            else if (moved > 0.005) {
              if (dp < -0.02) r.strobe.backwards++;
              if (dp > 2.5) r.strobe.jumps++;
              if (Math.abs(dp) > r.strobe.worst) { r.strobe.worst = Math.abs(dp); r.strobe.worstKey = `${p.key}@${f}`; }
              const s = Math.abs(dp) < 1e-4 ? (still.get(p.key) ?? 0) + 1 : 0;
              still.set(p.key, s);
              if (s === 10) r.freeze.runs++;
              if (s > r.freeze.longestFrames) { r.freeze.longestFrames = s; r.freeze.key = `${p.key}@${f}`; }
            }
          }
        }
        prev.set(p.key, { rep, phase, yaw, e: p.e, n: p.n });
      }
      if (shots && shotAt.has(f)) {
        const s = await page.evaluate(() => window.__pan.shot());
        const file = path.join(out, `${mode}-f${String(f).padStart(3, '0')}.jpg`);
        fs.writeFileSync(file, Buffer.from(s.jpg.split(',')[1], 'base64'));
        r.shots.push({ frame: f, file: path.basename(file), renderMs: +s.renderMs.toFixed(1), ...s.info });
        // Close-ups (pixels doubled, never smoothed): the 110 m and 200 m benches and the 350 m carriers.
        for (const [key, lane] of [['seat', 110], ['seat', 200], ['bundle', 350], ['boards', 350]]) {
          const crop = await page.evaluate(({ key, lane }) => {
            const p = window.__pan.crowd.sample(500).find((s) => s.key === `${key}_${lane}`);
            if (!p) return null;
            const [x, y] = window.__pan.toPixel(p.e, 0.9, p.n), [bw, bh] = window.__pan.buffer();
            // Six of the person's own projected heights across (so a 350 m walker fills the close-up).
            const tall = Math.abs(window.__pan.toPixel(p.e, 0, p.n)[1] - window.__pan.toPixel(p.e, 1.7, p.n)[1]);
            const w = Math.round(Math.min(bw / 12, Math.max(32, tall * 6))), h = Math.round(w * 0.6);
            if (x < w / 2 || x > bw - w / 2 || y < h / 2 || y > bh - h / 2) return null;
            return window.__pan.shot({ crop: [Math.round(x - w / 2), Math.round(y - h / 2), w, h], zoom: Math.max(2, Math.round(960 / w)) }).jpg;
          }, { key, lane });
          if (crop) fs.writeFileSync(path.join(out, `${mode}-f${String(f).padStart(3, '0')}-${key}${lane}.jpg`), Buffer.from(crop.split(',')[1], 'base64'));
        }
      }
    }
    r.census = await page.evaluate(() => { const c = window.__pan.census(); return { atlas: c.atlas, cardPoses: c.cardPoses, seated: c.seated, tier: c.tier }; });
    r.hasLoadReach = await page.evaluate(() => window.__pan.hasLoadReach);
    const sorted = [...r.stepMs].sort((a, b) => a - b);
    r.updateMs = { median: +sorted[Math.floor(sorted.length / 2)].toFixed(2), p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(2), max: +sorted.at(-1).toFixed(2) };
    delete r.stepMs;
    for (const k of Object.keys(r.px)) { const v = r.px[k]; r.px[k] = { meanPx: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1), frames: v.length }; }
    r.heading.worstDeg = +r.heading.worstDeg.toFixed(2); r.strobe.worst = +r.strobe.worst.toFixed(3); r.handover.worstPhaseGap = +r.handover.worstPhaseGap.toFixed(3);
    r.errors = errors.slice(0, 10);
    report.modes[mode] = r;
    console.log(mode, JSON.stringify({ updateMs: r.updateMs, heading: r.heading, strobe: r.strobe, freeze: r.freeze, handover: r.handover, census: r.census }));
    await page.close();
  }
} finally {
  fs.writeFileSync(path.join(out, 'trace.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
}
console.log(`wrote ${path.join(out, 'trace.json')}`);
