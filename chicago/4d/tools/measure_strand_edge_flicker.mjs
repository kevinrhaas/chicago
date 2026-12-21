#!/usr/bin/env node
/**
 * T-4324 (People H39): a DETERMINISTIC MODEL of hair-card edge flicker under identical camera pans
 * at 1440p and 4K, comparing the strand edge paths of renderers/web/js/human-strand-edge.js.
 *
 *   node tools/measure_strand_edge_flicker.mjs            the table
 *   node tools/measure_strand_edge_flicker.mjs --json     the same as JSON
 *
 * The gates (`gate` below) are run by tools/test_human_strand_edge.mjs, which tools/check.sh runs.
 *
 * WHAT IS MODELLED. One patch of level-0 hair cards (CARDS: 8 mm wide, 9 strands) near the tips,
 * turned 25 degrees to the pixel grid, panned at 1 % of the frame height a second at 60 fps for
 * 60 frames: the same world motion at both resolutions, so 4K's pixels see 1.5 times the speed.
 * Three framings: a head-and-shoulders portrait (0.6 m tall frame), a full figure (2.2 m) and a
 * near street view (5 m). Each pixel runs the strand shader's across-strand coverage (human-hair.js
 * STRAND_COLOR: `rate`, the strand's taper `w`, the antialiased step `aa`, the per-strand tip and the
 * mean where strands are under a pixel) at its centre, with fwidth from 2x2 quads as a GPU does.
 *
 *   sharpened  today: three's alpha-to-coverage chunk, smoothstep(.5, .5 + fwidth(a), a), then 4x
 *   filtered   ?hairedge=filtered: the shader's coverage to 4x unsharpened, under half a sample cut
 *   nomsaa     no multisampling (a phone, a weak computer): the 0.5 cut, for reference only
 *   truth      the strands' true coverage, box filtered over 6x6 points a pixel
 *
 * The hardware's alpha-to-sample mapping is implementation defined, so 4x is modelled two ways:
 * `round` (n = round(4a)) and `dither` (a 2x2 ordered dither, as several drivers do). Every gate
 * must hold under both.
 *
 * TRACKED EDGE FLICKER. Points fixed to the hair are tracked through the pan (bilinear reads of
 * each frame at the point's moving position); a point's flicker is the standard deviation of what
 * it reads over the frames, averaged over all points. The same tracker on `truth` is the reference
 * floor (bilinear reading of a moving image is not perfectly steady either). `excess` is a path's
 * flicker above that floor; `reduction` is 1 - excess(filtered) / excess(sharpened). The ticket asks
 * for a 30 % cut or the floor. Static error (mean |path - truth|) and bias (mean path - truth, a
 * fattened or thinned card) are reported so a steadier path cannot win by blurring or thickening.
 *
 * WHAT THIS IS NOT. It is a model of one shader's arithmetic, not a frame from a GPU. It leaves out
 * the strand wave noise, card layering and overlap, lighting, the hat band and real drivers' sample
 * patterns. The acceptance pans on real hardware at 1440p and 4K remain open; this predicts their
 * direction and sizes the switch, and the gate holds the model to that prediction.
 */
import { fileURLToPath } from 'node:url';

export const CARD = Object.freeze({ width_mm: 8, strands: 9, length_mm: 50 });
export const ANGLES = Object.freeze([5, 25, 60]); // the strands' turn to the pixel grid, degrees
export const RESOLUTIONS = Object.freeze({ '1440p': 1440, '4K': 2160 });
export const FRAMINGS = Object.freeze({ portrait: 600, bust: 1000, figure: 2200, street: 5000 }); // frame height, mm
export const PAN = Object.freeze({ frame_heights_per_s: .01, fps: 60, frames: 60, dir_deg: 20 });
const N = 96, SS = 6, SAMPLES = 4;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const fract = x => x - Math.floor(x);
function smoothstep(e0, e1, x) {
  if (!(e1 > e0)) return x > e0 ? 1 : 0; // as a GPU's clamp((x-e0)/0) resolves either side of the edge
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function hash(i) {
  let h = Math.imul((i | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** The strand shader's across-strand coverage at strand coordinate s and card fraction cy. */
export function strandCoverage(s, cy, rate) {
  const unresolved = smoothstep(1.25, 4.5, rate);
  const id = Math.floor(s), h = hash(id);
  const tipAt = 1 - h * .45;
  const along = cy / mix(tipAt, .775, unresolved);
  const f = Math.abs(fract(s) - .5) * 2;
  const cx = fract(s / CARD.strands);
  const edgeX = 1 - Math.abs(cx * 2 - 1);
  const thin = smoothstep(.5, 1, along) * (1.6 - edgeX) + 1 - smoothstep(0, .18, cy);
  const w = clamp(1.08 - thin * .8, .18, 1.08);
  const aa = clamp(rate * 1.5, .04, 1);
  let cov = (1 - smoothstep(w - aa, w + aa, f)) * (1 - smoothstep(.97, 1, along));
  const tipFade = mix(smoothstep(.7, 1, along), smoothstep(.55, 1, cy), unresolved);
  const mean = clamp(w, 0, 1) * (1 - tipFade);
  cov = mix(cov, mean, smoothstep(.5, 1.5, rate));
  return cov;
}

/** The strands' true footprint at one point: inside its own taper and before its own tip. */
function strandTruth(s, cy) {
  const id = Math.floor(s), h = hash(id);
  const along = cy / (1 - h * .45);
  if (along >= 1 || cy < 0) return 0;
  const f = Math.abs(fract(s) - .5) * 2;
  const cx = fract(s / CARD.strands);
  const edgeX = 1 - Math.abs(cx * 2 - 1);
  const thin = smoothstep(.5, 1, along) * (1.6 - edgeX) + 1 - smoothstep(0, .18, cy);
  const w = clamp(1.08 - thin * .8, .18, 1.08);
  return f < w ? 1 : 0;
}

/** A case: strands per pixel, card fraction per pixel and the pan per frame in pixels. */
export function caseFor(framing, resolution, angle = 25) {
  const H = RESOLUTIONS[resolution], frameMm = FRAMINGS[framing];
  const pxPerMm = H / frameMm, periodMm = CARD.width_mm / CARD.strands;
  const rate = 1 / (periodMm * pxPerMm);
  const speed = H * PAN.frame_heights_per_s / PAN.fps, d = PAN.dir_deg * Math.PI / 180;
  const th = angle * Math.PI / 180;
  return { framing, resolution, angle, rate, fwidthRate: rate * (Math.abs(Math.cos(th)) + Math.abs(Math.sin(th))), alongRate: 1 / (CARD.length_mm * pxPerMm), vx: speed * Math.cos(d), vy: speed * Math.sin(d) };
}

function render(c, t) {
  const th = c.angle * Math.PI / 180, ct = Math.cos(th), st = Math.sin(th);
  const ox = -c.vx * t, oy = -c.vy * t; // the hair moves with the pan: read it at the pixel minus the shift
  const S = (x, y) => c.rate * (ct * (x + ox) + st * (y + oy));
  const A = (x, y) => .74 + c.alongRate * (-st * (x + ox - N / 2) + ct * (y + oy - N / 2));
  const a = new Float64Array(N * N), truth = new Float64Array(N * N);
  const fwS = c.rate * (Math.abs(ct) + Math.abs(st));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    a[y * N + x] = strandCoverage(S(x + .5, y + .5), A(x + .5, y + .5), fwS);
    let sum = 0;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
      const px = x + (i + .5) / SS, py = y + (j + .5) / SS;
      sum += strandTruth(S(px, py), A(px, py));
    }
    truth[y * N + x] = sum / (SS * SS);
  }
  return { a, truth };
}

const BAYER = [.125, .625, .875, .375];
function samples(alpha, x, y, mapping) {
  if (mapping === 'dither') return clamp(Math.floor(alpha * SAMPLES + BAYER[(y & 1) * 2 + (x & 1)]), 0, SAMPLES);
  return clamp(Math.floor(alpha * SAMPLES + .5), 0, SAMPLES);
}

/** The three drawn paths of one frame, from the shader's per-pixel alpha. */
export function paths(a, mapping, rate) {
  // Where strands do not resolve the shader already draws their mean: keep today's sharpened alpha there.
  const k = smoothstep(.75, 1, rate);
  const sharpened = new Float64Array(N * N), filtered = new Float64Array(N * N), nomsaa = new Float64Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, v = a[i];
    // fine derivatives inside the 2x2 quad
    const qx = x ^ 1, qy = y ^ 1;
    const fw = Math.abs(a[y * N + qx] - v) + Math.abs(a[qy * N + x] - v);
    const sh = smoothstep(.5, .5 + fw, v);
    sharpened[i] = sh > 0 ? samples(sh, x, y, mapping) / SAMPLES : 0;
    const fv = mix(v, sh, k);
    filtered[i] = fv <= mix(.5 / SAMPLES, 0, k) ? 0 : samples(fv, x, y, mapping) / SAMPLES;
    nomsaa[i] = v > .5 ? 1 : 0;
  }
  return { sharpened, filtered, nomsaa };
}

function bilinear(img, x, y) {
  const x0 = Math.floor(x - .5), y0 = Math.floor(y - .5), fx = x - .5 - x0, fy = y - .5 - y0;
  const at = (i, j) => img[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
  return mix(mix(at(x0, y0), at(x0 + 1, y0), fx), mix(at(x0, y0 + 1), at(x0 + 1, y0 + 1), fx), fy);
}

/** Measure one case under one sample mapping. */
export function measureCase(c, mapping = 'round') {
  const names = ['truth', 'sharpened', 'filtered', 'nomsaa'];
  // A point fixed to the hair sits at p0 + v t in frame t; keep its whole path inside the patch.
  const far = 8 + Math.ceil(Math.hypot(c.vx, c.vy) * PAN.frames);
  const points = [];
  for (let y = 8; y < N - far; y += 2) for (let x = 8; x < N - far; x += 2) points.push([x + .5, y + .5]);
  const reads = Object.fromEntries(names.map(n => [n, points.map(() => [])]));
  const err = { sharpened: 0, filtered: 0, nomsaa: 0 }, bias = { sharpened: 0, filtered: 0, nomsaa: 0 };
  let pixels = 0;
  for (let t = 0; t < PAN.frames; t++) {
    const { a, truth } = render(c, t);
    const drawn = { truth, ...paths(a, mapping, c.fwidthRate) };
    for (const n of names) points.forEach(([px, py], k) => reads[n][k].push(bilinear(drawn[n], px + c.vx * t, py + c.vy * t)));
    for (let i = 0; i < N * N; i++) {
      for (const n of ['sharpened', 'filtered', 'nomsaa']) { err[n] += Math.abs(drawn[n][i] - truth[i]); bias[n] += drawn[n][i] - truth[i]; }
      pixels++;
    }
  }
  const flicker = {};
  for (const n of names) {
    let total = 0;
    for (const r of reads[n]) {
      const m = r.reduce((s, v) => s + v, 0) / r.length;
      total += Math.sqrt(r.reduce((s, v) => s + (v - m) ** 2, 0) / r.length);
    }
    flicker[n] = total / reads[n].length;
  }
  const excess = n => Math.max(0, flicker[n] - flicker.truth);
  const out = { framing: c.framing, resolution: c.resolution, angle: c.angle, mapping, rate: +c.rate.toFixed(3), fwidth_rate: +c.fwidthRate.toFixed(3),
    blend: smoothstep(.75, 1, c.fwidthRate),
    pan_px_per_frame: +Math.hypot(c.vx, c.vy).toFixed(3), points: points.length, floor: flicker.truth };
  for (const n of ['sharpened', 'filtered', 'nomsaa']) out[n] = { flicker: flicker[n], excess: excess(n), error: err[n] / pixels, bias: bias[n] / pixels };
  out.reduction = out.sharpened.excess > 0 ? 1 - out.filtered.excess / out.sharpened.excess : 0;
  return out;
}

export function measureAll() {
  const rows = [];
  for (const mapping of ['round', 'dither'])
    for (const angle of ANGLES) for (const framing of Object.keys(FRAMINGS)) for (const resolution of Object.keys(RESOLUTIONS))
      rows.push(measureCase(caseFor(framing, resolution, angle), mapping));
  return rows;
}

/** The model's gates. Returns a list of failures (empty when they hold). */
export function gate(rows) {
  const fails = [];
  for (const r of rows) {
    const id = `${r.framing} ${r.resolution} ${r.angle}deg ${r.mapping}`;
    if (r.blend >= 1) {
      // Strands under a pixel: the shader draws their mean and the switch keeps today's edge exactly.
      for (const k of ['flicker', 'error', 'bias']) if (r.filtered[k] !== r.sharpened[k]) fails.push(`${id}: unresolved strands changed (${k})`);
      continue;
    }
    // Resolved strands: no case flickers visibly more, and nothing is bought by blurring or thickening.
    if (r.filtered.excess > r.sharpened.excess + .002) fails.push(`${id}: excess flicker ${r.filtered.excess.toFixed(4)} > ${r.sharpened.excess.toFixed(4)} + .002`);
    if (r.filtered.error > r.sharpened.error + .005) fails.push(`${id}: static error ${r.filtered.error.toFixed(3)} > ${r.sharpened.error.toFixed(3)}`);
    if (Math.abs(r.filtered.bias) > Math.abs(r.sharpened.bias) + .005) fails.push(`${id}: coverage bias ${r.filtered.bias.toFixed(3)} vs ${r.sharpened.bias.toFixed(3)}`);
  }
  for (const m of ['round', 'dither']) for (const res of Object.keys(RESOLUTIONS)) {
    const sel = rows.filter(r => r.mapping === m && r.resolution === res && r.blend < 1);
    const sum = k => sel.reduce((s, r) => s + r[k].excess, 0);
    const cut = 1 - sum('filtered') / sum('sharpened');
    if (!sel.length || !(cut >= .3)) fails.push(`${m} ${res}: resolved-strand excess flicker cut ${(100 * cut).toFixed(1)} % < 30 %`);
  }
  return fails;
}

/** The resolved-strand totals the gate reads, a mapping and resolution each. */
export function totals(rows) {
  const out = [];
  for (const m of ['round', 'dither']) for (const res of Object.keys(RESOLUTIONS)) {
    const sel = rows.filter(r => r.mapping === m && r.resolution === res && r.blend < 1);
    const sum = k => sel.reduce((s, r) => s + r[k].excess, 0);
    out.push({ mapping: m, resolution: res, cases: sel.length, sharpened: sum('sharpened'), filtered: sum('filtered'), cut: 1 - sum('filtered') / sum('sharpened') });
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const rows = measureAll();
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows, null, 1));
  else {
    console.log('T-4324 strand edge model (not a GPU reading): tracked flicker, floor = truth through the same tracker');
    console.log('mapping framing  res   turn  rate  px/f  floor   sharp+  filt+   nomsaa+ cut     err s/f       bias s/f');
    for (const r of rows) console.log([r.mapping.padEnd(7), r.framing.padEnd(8), r.resolution.padEnd(5), String(r.angle).padStart(4), r.rate.toFixed(2).padStart(5),
      r.pan_px_per_frame.toFixed(2).padStart(5), r.floor.toFixed(4), r.sharpened.excess.toFixed(4), r.filtered.excess.toFixed(4),
      r.nomsaa.excess.toFixed(4).padStart(7), `${(100 * r.reduction).toFixed(1)}%`.padStart(6),
      `${r.sharpened.error.toFixed(3)}/${r.filtered.error.toFixed(3)}`, `${r.sharpened.bias.toFixed(3)}/${r.filtered.bias.toFixed(3)}`,
      r.blend >= 1 ? '(unresolved: unchanged)' : ''].join(' '));
    for (const t of totals(rows)) console.log(`resolved strands, ${t.mapping} ${t.resolution}: ${t.cases} cases, excess flicker ${t.sharpened.toFixed(4)} -> ${t.filtered.toFixed(4)}, cut ${(100 * t.cut).toFixed(1)} %`);
  }
  const fails = gate(rows);
  for (const f of fails) console.error(`FAIL ${f}`);
  console.log(fails.length ? `${fails.length} gate(s) fail` : `${rows.length} cases, every gate holds`);
}
