#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4324 (People H39): RENDERED pans of people's thin edges, today against the filtered switches.
 *
 *   node tools/pan_edge_flicker.mjs [--subjects john,frances] [--res 1440p,4K,phone]
 *        [--dist 1.5,3,8] [--frames 60] [--gpu] [--out DIR] [--json FILE] [--keep-frames]
 *
 * tools/measure_strand_edge_flicker.mjs and tools/measure_thin_edge_flicker.mjs MODEL the shader
 * arithmetic. This tool draws the real figure through the real renderer instead: it serves this tree,
 * opens tools/people_match_stage.html (one catalogue body through humans.js, on a multisampled
 * canvas, as the town draws a person) and pans the camera across the person, frame by frame, the same
 * pan for both paths:
 *
 *   today     ?hairedge=sharpened&rimedge=today&laceedge=today: the edges as they were drawn before
 *             round 3 turned the filtered ones on
 *   filtered  ?hairedge=filtered&rimedge=filtered&laceedge=filtered (human-strand-edge.js,
 *             human-thin-edge.js; the default since round 3)
 *   truth     today, drawn at REF_SCALE x the pixels (and multisampled) and box-filtered down:
 *             REF_SCALE^2 x 4 samples a pixel, the reference floor
 *
 * THE PAN. A pure screen-space pan, by the camera's view offset (three's setViewOffset), of
 * PAN.frame_heights_per_s of the frame height a second at PAN.fps, PAN.frames frames, at PAN.dir_deg:
 * the same pan the two models use, so their predictions can be checked against a drawing. A view
 * offset moves the picture without parallax and without moving anyone, so a point on the figure is
 * exactly where the offset says it is in every frame (no pose history is needed, nothing is skinned
 * differently between frames, and no frame reads another). Only a window round the head is drawn
 * (the window of a 2560x1440 or 3840x2160 frame, or a 390x780 phone at pixel ratio 1, as the phone
 * boots at Low sharpness): the projection is the full frame's, so every pixel is the size it would
 * be on that screen.
 *
 * TRACKED EDGE FLICKER, as the models define it: every pixel of a feature's footprint in frame 0 is
 * tracked through the pan (a bilinear read of frame k at the point's moved position); its flicker is
 * the standard deviation of the luma (Rec. 709 weights on the displayed sRGB values, 0..255) it reads
 * over the frames, averaged over the footprint. `floor` is the same tracker on `truth`; `excess` a
 * path's flicker above it; `reduction` = 1 - excess(filtered) / excess(today). `static` is the mean
 * |path - truth| in frame 0 over the footprint, so a steadier path cannot win by blurring.
 *
 * FOOTPRINTS. A feature's footprint is where frame 0 changes when its meshes are left out of the
 * colour pass (their shadows kept): hair cards and undercoat; the spectacle wire; the hat, as the band
 * of its outline; the lace garments. Grown by one pixel.
 *
 * WHAT A READING IS. Without --gpu, Chromium draws through ANGLE's SwiftShader: a software
 * rasteriser, but a real one, with real 4x multisampling, alpha-to-coverage and the shaders as they
 * ship. Its sample pattern and alpha-to-coverage mapping are SwiftShader's, not a GPU's. With --gpu
 * the browser's own GPU path is used (run it on the Mac, headed if headless has no GPU: --headed);
 * the JSON records the WebGL renderer string, so a reading says what drew it.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'tools/qa.mjs'));

export const SUBJECTS = Object.freeze({
  john: Object.freeze({ asset: 'glessner_john_j_1904', instance: 'hi_glessner_john_j_1904', year: 1904,
    why: 'gold wire spectacles, a felt derby brim, short hair and moustache' }),
  frances: Object.freeze({ asset: 'glessner_frances_m_1904', instance: 'hi_glessner_frances_m_1904', year: 1904,
    why: 'a bun under a plumed hat, a lace jabot' }),
});
export const RESOLUTIONS = Object.freeze({
  '1440p': Object.freeze({ w: 2560, h: 1440 }),
  '4K': Object.freeze({ w: 3840, h: 2160 }),
  phone: Object.freeze({ w: 390, h: 780 }),
});
export const DISTANCES = Object.freeze([1.5, 3, 8]);
export const PAN = Object.freeze({ frame_heights_per_s: .01, fps: 60, frames: 60, dir_deg: 20 });
export const FOV = 72;                // hud.js, the town's default vertical field of view
export const CROP_MAX = 448;          // the window drawn round the head, at most, in screen pixels
export const REF_SCALE = 4;
export const MODES = Object.freeze({ today: '&hairedge=sharpened&rimedge=today&laceedge=today', filtered: '&hairedge=filtered&rimedge=filtered&laceedge=filtered' });
/** Which meshes make each feature (by mesh or material name), and whether its footprint is an outline band. */
export const FEATURES = Object.freeze({
  hair: Object.freeze({ test: (o) => /hair_cards|hair_undercoat|_hair_lod\d/.test(o.name), band: false }),
  rims: Object.freeze({ test: (o) => o.name === 'spectacles_wire', band: false }),
  brim: Object.freeze({ test: (o) => /headwear_/.test(o.name), band: true }),
  lace: Object.freeze({ test: (o) => /lace/.test(o.name), band: false }),
  // a control, no switch: an ordinary thick silhouette (the coat's outline), what 4x multisampling leaves on any edge
  coat: Object.freeze({ test: (o) => /(frock_coat|lady_jacket)_body_lod\d/.test(o.name), band: true, control: true }),
});

const luma = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;

/** Bilinear read of a w x h luma image at (x, y); null outside. */
function sample(img, w, h, x, y) {
  if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return null;
  const x0 = Math.min(w - 2, Math.floor(x)), y0 = Math.min(h - 2, Math.floor(y));
  const fx = x - x0, fy = y - y0, i = y0 * w + x0;
  return (img[i] * (1 - fx) + img[i + 1] * fx) * (1 - fy) + (img[i + w] * (1 - fx) + img[i + w + 1] * fx) * fy;
}

/** Mean over a footprint of each tracked point's standard deviation through the pan. */
export function trackedFlicker(frames, w, h, offsets, mask) {
  let sum = 0, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!mask[y * w + x]) continue;
    let s = 0, s2 = 0, k = 0, ok = true;
    for (let f = 0; f < frames.length; f++) {
      const v = sample(frames[f], w, h, x - offsets[f][0], y - offsets[f][1]);
      if (v === null) { ok = false; break; }
      s += v; s2 += v * v; k++;
    }
    if (!ok) continue;
    const m = s / k;
    sum += Math.sqrt(Math.max(0, s2 / k - m * m)); n++;
  }
  return n ? { flicker: sum / n, points: n } : { flicker: 0, points: 0 };
}

/** Mean |a - b| and mean (a - b) over a footprint. */
export function staticError(a, b, mask) {
  let e = 0, bias = 0, n = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) { e += Math.abs(a[i] - b[i]); bias += a[i] - b[i]; n++; }
  return n ? { error: e / n, bias: bias / n } : { error: 0, bias: 0 };
}

/** Grow a mask by r pixels (square). */
export function grow(mask, w, h, r = 1) {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!mask[y * w + x]) continue;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < w && Y < h) out[Y * w + X] = 1;
    }
  }
  return out;
}
/** The band of a mask's outline: grown minus shrunk. */
export function band(mask, w, h, r = 1) {
  const g = grow(mask, w, h, r);
  const inv = mask.map((v) => (v ? 0 : 1));
  const shrunk = grow(inv, w, h, r).map((v) => (v ? 0 : 1));
  return g.map((v, i) => (v && !shrunk[i] ? 1 : 0));
}

export function panOffsets(res, frames = PAN.frames) {
  const v = PAN.frame_heights_per_s * res.h / PAN.fps, a = PAN.dir_deg * Math.PI / 180;
  return Array.from({ length: frames }, (_, k) => [k * v * Math.cos(a), k * v * Math.sin(a)]);
}

// ------------------------------------------------------------------------------------ the page

/* In the page: frame the head, settle the layer, and draw windows of the full frame. */
const PAGE = {
  frame: ({ distance, crop }) => {
    const s = window.__stage, { THREE, camera, layer } = s;
    s.pose({ pose: 'stand', at_s: 2 });
    const shot = s.shoot({ distance_m: distance, bearing_off_heading_deg: 25, eye_m: 1.68, aim_below_head_m: 0.08 });
    camera.fov = 72; camera.updateProjectionMatrix();
    layer.update(0, camera, null, 0);
    const [hx, hy, hz] = s.head();
    const at = new THREE.Vector3(hx, hy - 0.08, hz).project(camera);
    s.__pan = { crop, at: [at.x, at.y], shot };
    return s.__pan;
  },
  draw: ({ full, crop, offset, scale }) => {
    const s = window.__stage, { renderer, scene, camera } = s;
    const [W, H] = full, [cw, ch] = crop;
    // the window, centred on the head's point in the full frame
    const cx = (s.__pan.at[0] + 1) / 2 * W, cy = (1 - s.__pan.at[1]) / 2 * H;
    const x0 = Math.round(cx - cw / 2), y0 = Math.round(cy - ch / 2);
    camera.aspect = W / H;
    camera.setViewOffset(W * scale, H * scale, (x0 + offset[0]) * scale, (y0 + offset[1]) * scale, cw * scale, ch * scale);
    renderer.setPixelRatio(1);
    renderer.setSize(cw * scale, ch * scale, false);
    renderer.render(scene, camera);
    const gl = renderer.getContext(), w = cw * scale, h = ch * scale;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // box filter by `scale` and flip to top-down; luma of the displayed sRGB values
    const out = new Float32Array(cw * ch), rgb = new Uint8Array(cw * ch * 3), k = 1 / (scale * scale);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) {
        const p = ((h - 1 - (y * scale + j)) * w + x * scale + i) * 4;
        r += px[p]; g += px[p + 1]; b += px[p + 2];
      }
      r *= k; g *= k; b *= k;
      const o = y * cw + x;
      out[o] = .2126 * r + .7152 * g + .0722 * b;
      rgb[o * 3] = r; rgb[o * 3 + 1] = g; rgb[o * 3 + 2] = b;
    }
    const enc = (a) => { let str = ''; const u = new Uint8Array(a.buffer); for (let i = 0; i < u.length; i += 0x8000) str += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(str); };
    return { luma: enc(out), rgb: enc(rgb) };
  },
  // Leave a feature out of the colour pass only: its shadows stay, so a footprint is the feature itself.
  hide: ({ test }) => {
    const s = window.__stage, f = new Function('o', `return (${test})(o)`);
    const hidden = [];
    s.actor.root.traverse((o) => {
      if (!o.isMesh || !o.visible || !f(o)) return;
      const keep = o.material;
      o.material = (Array.isArray(keep) ? keep : [keep]).map((m) => Object.assign(m.clone(), { colorWrite: false, depthWrite: false }));
      if (!Array.isArray(keep)) o.material = o.material[0];
      hidden.push([o, keep]);
    });
    s.__hidden = hidden;
    return hidden.map(([o]) => o.name);
  },
  show: () => { for (const [o, m] of window.__stage.__hidden ?? []) o.material = m; window.__stage.__hidden = []; },
  info: () => {
    const s = window.__stage, gl = s.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return { samples: gl.getParameter(gl.SAMPLES), antialias: gl.getContextAttributes().antialias,
      renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), search: location.search };
  },
};

const decode = (b64, Type) => { const buf = Buffer.from(b64, 'base64'); return new Type(buf.buffer, buf.byteOffset, buf.byteLength / Type.BYTES_PER_ELEMENT); };

function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
    '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm' };
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(ROOT, u);
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

async function openStage(browser, port, subject, mode) {
  const page = await browser.newPage({ viewport: { width: 640, height: 640 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const sub = SUBJECTS[subject];
  await page.goto(`http://127.0.0.1:${port}/tools/people_match_stage.html?asset=${sub.asset}&lod=0&instance=${sub.instance}&year=${sub.year}&w=640&h=640&fov=${FOV}${MODES[mode]}`);
  await page.waitForFunction(() => window.__stage?.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__stage.ready);
  return { page, errors };
}

const call = (page, fn, arg) => page.evaluate(`(${fn.toString()})(${JSON.stringify(arg)})`);

async function drawPan(page, full, crop, offsets, scale) {
  const lumas = [], rgbs = [];
  for (const offset of offsets) {
    const r = await call(page, PAGE.draw, { full: [full.w, full.h], crop, offset, scale });
    lumas.push(decode(r.luma, Float32Array)); rgbs.push(decode(r.rgb, Uint8Array));
  }
  return { lumas, rgbs };
}

/** One subject, one resolution, one distance: footprints, three pans, the numbers. */
export async function measure(browser, port, { subject, res, distance, frames = PAN.frames, keep = null }) {
  const full = RESOLUTIONS[res];
  const offsets = panOffsets(full, frames);
  const crop = [Math.min(CROP_MAX, full.w), Math.min(CROP_MAX, full.h)];
  const pages = {};
  for (const mode of Object.keys(MODES)) {
    pages[mode] = await openStage(browser, port, subject, mode);
    await call(pages[mode].page, PAGE.frame, { distance, crop });
  }
  const info = await call(pages.today.page, PAGE.info);
  info.filtered_search = (await call(pages.filtered.page, PAGE.info)).search;
  // footprints from frame 0, today
  const [cw, ch] = crop;
  const base = (await drawPan(pages.today.page, full, crop, [offsets[0]], 1)).lumas[0];
  const masks = {};
  for (const [name, f] of Object.entries(FEATURES)) {
    const hidden = await call(pages.today.page, PAGE.hide, { test: f.test.toString() });
    if (!hidden.length) continue;
    const without = (await drawPan(pages.today.page, full, crop, [offsets[0]], 1)).lumas[0];
    await call(pages.today.page, PAGE.show);
    let m = new Uint8Array(cw * ch);
    for (let i = 0; i < m.length; i++) m[i] = Math.abs(base[i] - without[i]) > 1 ? 1 : 0;
    m = f.band ? band(m, cw, ch, 1) : grow(m, cw, ch, 1);
    const count = m.reduce((a, b) => a + b, 0);
    if (count >= 12) masks[name] = { mask: m, hidden, pixels: count };
  }
  const pans = {
    today: await drawPan(pages.today.page, full, crop, offsets, 1),
    filtered: await drawPan(pages.filtered.page, full, crop, offsets, 1),
    truth: await drawPan(pages.today.page, full, crop, offsets, REF_SCALE),
  };
  const errors = Object.fromEntries(Object.entries(pages).map(([k, v]) => [k, v.errors]));
  for (const { page } of Object.values(pages)) await page.close();
  const features = {};
  for (const [name, { mask, hidden, pixels }] of Object.entries(masks)) {
    const fl = Object.fromEntries(Object.entries(pans).map(([k, p]) => [k, trackedFlicker(p.lumas, cw, ch, offsets, mask)]));
    const floor = fl.truth.flicker;
    const exT = Math.max(0, fl.today.flicker - floor), exF = Math.max(0, fl.filtered.flicker - floor);
    const stT = staticError(pans.today.lumas[0], pans.truth.lumas[0], mask), stF = staticError(pans.filtered.lumas[0], pans.truth.lumas[0], mask);
    let changed = 0;
    for (let f = 0; f < offsets.length; f++) for (let i = 0; i < mask.length; i++) if (mask[i] && Math.abs(pans.today.lumas[f][i] - pans.filtered.lumas[f][i]) > 1) { changed++; }
    features[name] = {
      meshes: hidden, pixels, points: fl.today.points,
      flicker: { today: +fl.today.flicker.toFixed(3), filtered: +fl.filtered.flicker.toFixed(3), floor: +floor.toFixed(3) },
      excess: { today: +exT.toFixed(3), filtered: +exF.toFixed(3) },
      reduction: exT > 0.05 ? +(1 - exF / exT).toFixed(3) : null,
      raw_reduction: fl.today.flicker > 0 ? +(1 - fl.filtered.flicker / fl.today.flicker).toFixed(3) : null,
      static: { today: +stT.error.toFixed(3), filtered: +stF.error.toFixed(3), bias_today: +stT.bias.toFixed(3), bias_filtered: +stF.bias.toFixed(3) },
      changed_fraction: +(changed / (pixels * offsets.length)).toFixed(4),
    };
  }
  if (keep) {
    fs.mkdirSync(keep, { recursive: true });
    const tag = `${subject}-${res}-${distance}m`;
    for (const [k, p] of Object.entries(pans)) {
      const all = Buffer.concat(p.rgbs.map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)));
      fs.writeFileSync(path.join(keep, `${tag}-${k}.rgb`), all);
    }
    for (const [name, { mask }] of Object.entries(masks)) fs.writeFileSync(path.join(keep, `${tag}-mask-${name}.u8`), Buffer.from(mask));
    fs.writeFileSync(path.join(keep, `${tag}.json`), JSON.stringify({ crop, frames: offsets.length, offsets }, null, 1));
  }
  return { subject, res, full: [full.w, full.h], distance, crop, frames: offsets.length, info, page_errors: errors, features };
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const subjects = opt('--subjects', 'john,frances').split(',');
  const resList = opt('--res', '1440p,4K').split(',');
  const dists = opt('--dist', DISTANCES.join(',')).split(',').map(Number);
  const frames = Number(opt('--frames', PAN.frames));
  const keep = args.includes('--keep-frames') ? opt('--out', path.join(ROOT, '.pan-edge-flicker')) : null;
  const gpu = args.includes('--gpu');
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: !args.includes('--headed'), executablePath: process.env.PW_EXECUTABLE || undefined,
    args: gpu ? ['--ignore-gpu-blocklist', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const server = await serve();
  const port = server.address().port;
  const results = [];
  try {
    for (const subject of subjects) for (const res of resList) for (const distance of dists) {
      const t0 = Date.now();
      const r = await measure(browser, port, { subject, res, distance, frames, keep });
      r.seconds = Math.round((Date.now() - t0) / 1000);
      results.push(r);
      for (const [name, f] of Object.entries(r.features)) {
        console.log(`${subject.padEnd(8)} ${res.padEnd(6)} ${String(distance).padStart(4)} m  ${name.padEnd(5)} px ${String(f.pixels).padStart(6)}  flicker today ${f.flicker.today.toFixed(2)}  filtered ${f.flicker.filtered.toFixed(2)}  floor ${f.flicker.floor.toFixed(2)}  excess cut ${f.reduction === null ? '  -  ' : (f.reduction * 100).toFixed(1).padStart(5) + '%'}  static ${f.static.today.toFixed(2)}->${f.static.filtered.toFixed(2)}`);
      }
      if (Object.values(r.page_errors).some((e) => e.length)) console.log('page errors', JSON.stringify(r.page_errors));
    }
  } finally {
    await browser.close();
    server.close();
  }
  const out = { tool: 'tools/pan_edge_flicker.mjs', ticket: 'T-4324', pan: PAN, fov_deg: FOV, ref_scale: REF_SCALE, modes: MODES,
    when: new Date().toISOString(), results };
  const json = opt('--json', null);
  if (json) fs.writeFileSync(json, JSON.stringify(out, null, 1) + '\n');
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
