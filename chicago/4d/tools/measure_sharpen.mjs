#!/usr/bin/env node
/**
 * T-4038 — DOES THE SHARPEN PASS PAY FOR ITSELF?
 *
 *   node tools/measure_sharpen.mjs [--years 1904,1835] [--only desktop|phone]
 *        [--scales 1,0.9,0.8,0.67,0.55] [--reps 3] [--json f] [--shots dir]
 *        [--desktop-size 1280x800@1] [--quality 1] [--stops 0.2]
 *
 * The pass (renderers/web/js/sharpen.js) runs only on a frame the frame governor draws
 * below the visitor's Sharpness. So the question is the ticket's: does it cost less than
 * the detail it wins back? Both halves are read on the same frame, in one synchronous
 * call, so nothing in the town moves between the readings:
 *
 *   cost    the scene drawn at each governor scale (`renderer.render` to a finished GPU,
 *           a one-pixel read forcing it), and the pass alone on top of it (the copy and
 *           the five-tap draw), each the median of --reps.
 *   detail  every frame read back and stretched to the full-scale canvas size the way the
 *           browser stretches a smaller drawing buffer (bilinear), then compared with the
 *           full-scale frame: EDGE = mean luma gradient as a share of the full frame's
 *           (how sharp it reads), ERR = mean absolute luma difference from it (how far
 *           from the right picture it is, 0..255).
 *
 * The pay-off: the scale an unsharpened frame would need to reach the sharpened frame's
 * EDGE (interpolated along the unsharpened row), and what the scene costs there against
 * here. The pass pays where it costs less than that difference and moves ERR up by under a
 * tenth: a sharpen steepens the edges the stretch blurred, it cannot put back pixels that
 * were never drawn, so ERR rising a little is its nature; rising a lot would be ringing.
 *
 * Desktop stand-in: the owner's weak PC class (Bill's UHD 630: dpr 1, Sharpness Low, so
 * the cap is 1 and Fast pacing draws a moving frame at 0.55, a still one at 0.67). Phone:
 * 390x780 at dpr 3, touch, Sharpness Low (cap 1), Light detail. The runner has no GPU:
 * SwiftShader rasterises on the CPU, so READ THE MILLISECONDS AS SHARES of the frame
 * (T-2099-still-frame.md § the method). A fill-bound integrated GPU or a phone spends its
 * frame the same way round: in pixels shaded, which the pass adds few of.
 *
 * It serves the SOURCE tree (renderers/web/index.html), so no publish is needed.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const YEARS = arg('years', '1904,1835').split(',');
const ONLY = arg('only', null);
const SCALES = arg('scales', '1,0.9,0.8,0.67,0.55').split(',').map(Number);
const REPS = Number(arg('reps', 3));
const JSON_OUT = arg('json', null);
const SHOTS = arg('shots', null);
const STOPS = arg('stops', null);
const QUALITY = Number(arg('quality', 1));
const PORT = Number(process.env.SHARPEN_PORT || 4219);
const [DW, DH, DS] = (arg('desktop-size', '1280x800@1').match(/^(\d+)x(\d+)@([\d.]+)$/) ?? [0, 1280, 800, 1]).slice(1).map(Number);

const STANDS = { 1904: { anchor: 'glessner_house' }, 1835: { anchor: null }, 1871: { anchor: 'fire_court_house' }, 1812: { anchor: 'first_fort_parade' } };
const VIEWPORTS = [
  { id: 'desktop', width: DW, height: DH, scale: DS, touch: false, mobile: false, detail: 'balanced', quality: QUALITY },
  { id: 'phone', width: 390, height: 780, scale: 3, touch: true, mobile: true, detail: 'light', quality: 1 },
].filter((v) => !ONLY || v.id === ONLY);

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
  '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2', '.txt': 'text/plain', '.md': 'text/markdown',
};
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(ROOT, url);
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

/** Runs in the page, synchronously: every reading of one frame. */
function measure({ scales, reps, stops, crop }) {
  const a = window.__chicago4d, r = a.renderer, gl = r.getContext();
  const sp = a.sharpen;
  if (stops !== null) sp.setStops(Number(stops));
  const cap = a.governor.ceiling;
  const before = r.getPixelRatio();
  const sync = () => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); };
  const draw = () => r.render(a.scene3d, a.camera);
  const med = (xs) => xs.slice().sort((x, y) => x - y)[xs.length >> 1];
  // The frame read back as a canvas (rows flipped), and then stretched to the full size.
  const grab = () => {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const img = c.getContext('2d').createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    c.getContext('2d').putImageData(img, 0, 0);
    return c;
  };
  let full = null; // [w, h] of the full-scale canvas
  const stretch = (c) => {
    if (c.width === full[0] && c.height === full[1]) return c;
    const o = document.createElement('canvas'); o.width = full[0]; o.height = full[1];
    const x = o.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'low';
    x.drawImage(c, 0, 0, full[0], full[1]);
    return o;
  };
  const luma = (c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const L = new Float32Array(c.width * c.height);
    for (let i = 0; i < L.length; i++) L[i] = 0.2126 * d[4 * i] + 0.7152 * d[4 * i + 1] + 0.0722 * d[4 * i + 2];
    return L;
  };
  const edge = (L, w, h) => {
    let s = 0;
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
      const i = y * w + x; s += Math.abs(L[i + 1] - L[i]) + Math.abs(L[i + w] - L[i]);
    }
    return s / ((w - 1) * (h - 1));
  };
  const err = (L, R) => { let s = 0; for (let i = 0; i < L.length; i++) s += Math.abs(L[i] - R[i]); return s / L.length; };
  const rows = [];
  let ref = null;
  const pics = {};
  for (const s of scales) {
    r.setPixelRatio(cap * s);
    draw(); sync(); // the resize and anything it rebuilt, out of the reading
    const scene = [], pass = [];
    for (let i = 0; i < reps; i++) {
      let t = performance.now(); draw(); sync(); scene.push(performance.now() - t);
      t = performance.now(); sp.apply(); sync(); pass.push(performance.now() - t);
    }
    draw();
    const off = grab();
    sp.apply();
    const on = grab();
    if (!full) full = [off.width, off.height];
    const offF = stretch(off), onF = stretch(on);
    const Loff = luma(offF), Lon = luma(onF);
    if (!ref) ref = { L: Loff, e: edge(Loff, full[0], full[1]) };
    const row = { scale: s, ratio: r.getPixelRatio(), w: off.width, h: off.height, sceneMs: med(scene), passMs: med(pass),
      edgeOff: edge(Loff, full[0], full[1]) / ref.e, edgeOn: edge(Lon, full[0], full[1]) / ref.e,
      errOff: err(Loff, ref.L), errOn: err(Lon, ref.L) };
    rows.push(row);
    // Crops for the PR: the same window of the full-scale frame, at 2x, nearest.
    const crop2 = (c) => {
      const [cx, cy, cw, ch] = crop.map((v, k) => Math.round(v * (k % 2 ? full[1] : full[0])));
      const o = document.createElement('canvas'); o.width = cw * 2; o.height = ch * 2;
      const x = o.getContext('2d'); x.imageSmoothingEnabled = false;
      x.drawImage(c, cx, cy, cw, ch, 0, 0, cw * 2, ch * 2);
      return o;
    };
    pics[s] = { off: crop2(offF), on: crop2(onF) };
  }
  // One panel per reduced scale: full | reduced as the browser stretches it | reduced, sharpened.
  const panels = {};
  const fullCrop = pics[scales[0]].off;
  for (const s of scales.slice(1)) {
    const cw = fullCrop.width, ch = fullCrop.height, gap = 6, head = 22;
    const o = document.createElement('canvas'); o.width = cw * 3 + gap * 2; o.height = ch + head;
    const x = o.getContext('2d');
    x.fillStyle = '#111'; x.fillRect(0, 0, o.width, o.height);
    x.fillStyle = '#eee'; x.font = '14px sans-serif';
    const pct = Math.round(s * 100);
    [[fullCrop, 'full sharpness'], [pics[s].off, `${pct} %, as today`], [pics[s].on, `${pct} %, sharpened`]].forEach(([c, label], k) => {
      x.drawImage(c, k * (cw + gap), head);
      x.fillText(label, k * (cw + gap) + 6, 16);
    });
    panels[s] = o.toDataURL('image/jpeg', 0.82);
    panels[`${s}-off`] = pics[s].off.toDataURL('image/jpeg', 0.82);
    panels[`${s}-on`] = pics[s].on.toDataURL('image/jpeg', 0.82);
  }
  panels.full = fullCrop.toDataURL('image/jpeg', 0.82);
  r.setPixelRatio(before);
  return { cap, full, rows, panels, amount: sp.amount, stats: sp.stats };
}

/** The unsharpened scale with the same EDGE, and the scene's cost there (linear between rows). */
function payoff(rows) {
  const off = rows.slice().sort((x, y) => x.scale - y.scale);
  const at = (key, val, out) => {
    for (let i = 0; i < off.length - 1; i++) {
      const p = off[i], q = off[i + 1];
      if ((val - p[key]) * (val - q[key]) <= 0 && p[key] !== q[key]) return p[out] + (q[out] - p[out]) * (val - p[key]) / (q[key] - p[key]);
    }
    return null;
  };
  return rows.filter((r) => r.scale < 1).map((r) => {
    const eqScale = r.edgeOn >= 1 ? 1 : at('edgeOff', r.edgeOn, 'scale');
    const eqMs = eqScale === null ? null : at('scale', eqScale, 'sceneMs');
    const wins = eqMs === null ? null : eqMs - r.sceneMs;
    return { scale: r.scale, eqScale, sceneMs: r.sceneMs, eqMs, winsMs: wins, passMs: r.passMs,
      passShare: r.passMs / r.sceneMs, pays: wins !== null && r.passMs < wins && r.errOn <= r.errOff * 1.1,
      errBetter: r.errOff - r.errOn, capped: r.edgeOn >= 1 };
  });
}

const fmt = (x, d = 2) => (x === null || x === undefined || Number.isNaN(x) ? '—' : Number(x).toFixed(d));
const out = { when: new Date().toISOString(), reps: REPS, runs: [] };
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined });
for (const year of YEARS) for (const vp of VIEWPORTS) {
  const stand = STANDS[year] ?? {};
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.scale,
    hasTouch: vp.touch, isMobile: vp.mobile });
  await ctx.addInitScript(({ quality, detail }) => {
    try {
      const k = 'chicago4d.settings';
      const s = JSON.parse(localStorage.getItem(k) || '{}');
      s.quality = quality; s.detail = detail; s.pacing = 'adaptive';
      localStorage.setItem(k, JSON.stringify(s));
    } catch { /* first visit */ }
  }, { quality: vp.quality, detail: vp.detail });
  const page = await ctx.newPage();
  page.setDefaultTimeout(1_500_000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const t0 = Date.now();
  const q = stand.anchor ? `&anchor=${stand.anchor}` : '';
  await page.goto(`http://127.0.0.1:${PORT}/renderers/web/index.html?year=${year}${q}`);
  await page.waitForFunction(() => window.__chicago4d?.ready === true, null, { timeout: 1_500_000 });
  await page.waitForFunction(() => window.__chicago4d.welcome?.state === 'welcome', null, { timeout: 120_000 }).catch(() => {});
  await page.evaluate(async ({ anchor }) => {
    const a = window.__chicago4d;
    if (a.welcome?.state !== 'welcome') a.welcome.show();
    a.welcome.enter('spawn');
    document.getElementById('control-help-gotit')?.click();
    if (anchor) a.goTo(anchor);
    a.setFly(false);
  }, { anchor: stand.anchor });
  await page.waitForTimeout(10_000);
  await page.evaluate(() => window.__chicago4d.setAnimationHold(true));
  await page.waitForTimeout(1_000);
  const crop = vp.id === 'phone' ? [0.18, 0.3, 0.64, 0.32] : [0.3, 0.28, 0.32, 0.3];
  const m = await page.evaluate(measure, { scales: SCALES, reps: REPS, stops: STOPS, crop });
  const pay = payoff(m.rows);
  const run = { year, viewport: vp.id, bootS: Math.round((Date.now() - t0) / 1000), cap: m.cap, full: m.full,
    amount: m.amount, rows: m.rows, payoff: pay, errors: errors.slice(0, 5) };
  out.runs.push(run);
  console.log(`\n== ${year} ${vp.id} (${vp.width}x${vp.height} @${vp.scale}, ${vp.detail}, cap ${m.cap}, full frame ${m.full.join('x')}), RCAS amount ${fmt(m.amount)}`);
  console.log('scale  buffer      scene ms  pass ms  pass/scene  EDGE off  EDGE on  ERR off  ERR on');
  for (const r of m.rows) {
    console.log(`${fmt(r.scale).padStart(5)}  ${`${r.w}x${r.h}`.padEnd(10)} ${fmt(r.sceneMs, 1).padStart(8)} ${fmt(r.passMs, 1).padStart(8)}  ${fmt(100 * r.passMs / r.sceneMs, 1).padStart(8)} %` +
      `  ${fmt(100 * r.edgeOff, 1).padStart(6)} %  ${fmt(100 * r.edgeOn, 1).padStart(5)} %  ${fmt(r.errOff).padStart(7)}  ${fmt(r.errOn).padStart(6)}`);
  }
  console.log('pay-off (the unsharpened scale with the sharpened EDGE, and the scene cost to get there):');
  for (const p of pay) {
    console.log(`  ${fmt(p.scale)}: like ${p.capped ? 'full scale or past it' : fmt(p.eqScale)} unsharpened; reaching it costs ${fmt(p.winsMs, 1)} ms,` +
      ` the pass ${fmt(p.passMs, 1)} ms (${fmt(100 * p.passShare, 1)} % of the scene) -> ${p.pays ? 'PAYS' : 'does not pay'}` +
      ` (ERR ${p.errBetter >= 0 ? 'down' : 'up'} ${fmt(Math.abs(p.errBetter))} of 255)`);
  }
  if (errors.length) console.log(`page errors: ${errors.length} (first: ${errors[0].slice(0, 160)})`);
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    for (const [k, url] of Object.entries(m.panels)) {
      fs.writeFileSync(path.join(SHOTS, `${year}-${vp.id}-${k}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    }
  }
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, `${JSON.stringify(out, (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v), 2)}\n`);
  await ctx.close();
}
await browser.close();
server.close();
